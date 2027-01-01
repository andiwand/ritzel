#include <di2/telemetry.hpp>

#include <array>
#include <cstddef>
#include <cstdint>
#include <cstdlib>
#include <initializer_list>
#include <iostream>
#include <span>
#include <string_view>

namespace {

// Keep checks active in release builds too.
void check(bool passed, std::string_view message) {
    if (!passed) {
        std::cerr << message << '\n';
        std::exit(EXIT_FAILURE);
    }
}

void battery() {
    const std::array<std::uint8_t, 2> extra{70, 0};
    check(di2::parse_battery({}) == std::unexpected(di2::ParseError::invalid_length),
          "Empty battery reading");
    check(di2::parse_battery(extra) == std::unexpected(di2::ParseError::invalid_length),
          "Extra battery byte");

    for (int i = 0; i <= 255; ++i) {
        const std::array value{static_cast<std::uint8_t>(i)};
        const auto result = di2::parse_battery(value);
        if (i <= 100) {
            check(result == i, "Battery percentage must be preserved");
        } else {
            check(result == std::unexpected(di2::ParseError::invalid_value),
                  "Invalid battery percentage");
        }
    }
}

void gears() {
    // Synthetic notification. No assumption about which chainring is larger.
    std::array<std::uint8_t, 17> value{};
    value[3] = 1;
    value[4] = 2;
    value[5] = 7;
    value[6] = 12;

    const auto result = di2::parse_gears(value);
    check(result && result->rear == di2::GearPosition{7, 12}, "Rear gear");
    check(result->unverified_front == di2::GearPosition{1, 2}, "Possible front gear");

    for (std::size_t length = 0; length < value.size(); ++length) {
        check(di2::parse_gears(std::span{value}.first(length)) ==
                  std::unexpected(di2::ParseError::invalid_length),
              "Truncated gear notification");
    }
    const std::array<std::uint8_t, 18> longer{};
    check(di2::parse_gears(longer) == std::unexpected(di2::ParseError::invalid_length),
          "Longer gear notification");

    for (const auto front : {di2::GearPosition{255, 255}, {0, 2}, {3, 2}, {1, 0}, {1, 4}}) {
        value[3] = front.number;
        value[4] = front.count;
        const auto parsed = di2::parse_gears(value);
        check(parsed && parsed->rear == result->rear && !parsed->unverified_front,
              "Unknown front must preserve the rear gear");
    }

    for (const auto rear : {di2::GearPosition{1, 12}, {12, 12}, {14, 14}}) {
        value[5] = rear.number;
        value[6] = rear.count;
        const auto parsed = di2::parse_gears(value);
        check(parsed && parsed->rear == rear, "Valid rear gear boundary");
    }

    for (const auto rear : {di2::GearPosition{0, 12}, {13, 12}, {1, 0}, {1, 15}, {255, 255}}) {
        value[5] = rear.number;
        value[6] = rear.count;
        check(di2::parse_gears(value) == std::unexpected(di2::ParseError::invalid_value),
              "Invalid rear gear");
    }
}

void shifter_cells() {
    std::array<std::uint8_t, 6> frame{6, 0x12, 0, 0, 0x11, 0x80};
    auto cells = di2::parse_shifter_cells(frame);
    check(cells && cells->left == di2::ShifterCell{3, 2}, "Left cell in last slot");
    check(cells->right == di2::ShifterCell{0, 0}, "Known side with unknown level");
    frame[2] = 0x11;
    cells = di2::parse_shifter_cells(frame);
    check(cells && !cells->left && cells->right, "Ignore only the duplicated side");
    frame[0] = 4;
    check(!di2::parse_shifter_cells(frame), "Unrelated short report");
    check(!di2::parse_shifter_cells(std::span{frame}.first(5)), "Truncated cell report");
}

void switch_reports() {
    std::array<std::uint8_t, 10> frame{0x33, 0x41, 0x18, 7, 0xe2, 0x03, 0xff, 0xe0, 1, 0xff};
    const auto report = di2::parse_switch_report(frame);
    check(report && report->slot == 7, "Preserve the pairing slot");
    check(report->switches[0] == di2::SwitchSample{2, 7}, "Idle paddle");
    check(report->switches[1] == di2::SwitchSample{3, 0}, "Pressed paddle");
    check(!report->switches[2], "Absent switch");
    check(report->switches[3] == di2::SwitchSample{0, 7}, "Function zero is present");

    for (int code = 0; code < 255; ++code) {
        frame[5] = static_cast<std::uint8_t>(code);
        const auto parsed = di2::parse_switch_report(frame);
        check(parsed && parsed->switches[1].has_value(), "Preserve unknown switch codes");
        const auto sample = *parsed->switches[1];
        check(sample.function_code == code % 32 && sample.state_code == code / 32,
              "Changing switch state must preserve the function");
    }
    for (std::size_t n = 0; n < frame.size(); ++n) {
        check(di2::parse_switch_report(std::span{frame}.first(n)) ==
                  std::unexpected(di2::ParseError::invalid_length),
              "Truncated switch report");
    }
    const std::array<std::uint8_t, 11> longer{};
    check(di2::parse_switch_report(longer) == std::unexpected(di2::ParseError::invalid_length),
          "Longer switch report");
    for (std::size_t i = 0; i < 3; ++i) {
        frame[i] ^= 1;
        check(di2::parse_switch_report(frame) == std::unexpected(di2::ParseError::invalid_value),
              "Unrelated report");
        frame[i] ^= 1;
    }
}

void paddle_taps() {
    di2::PaddleReader reader;
    auto sample = [&reader](std::uint8_t slot, std::uint8_t x, std::uint8_t y) {
        const std::array<std::uint8_t, 10> data{0x33, 0x41, 0x18, slot, x, y, 0xff, 0xff, 0, 0};
        return reader.receive(data);
    };
    const std::expected<std::optional<di2::PaddleTap>, di2::ParseError> none{};
    const auto conflict = std::unexpected(di2::ParseError::invalid_value);

    check(sample(7, 0x22, 0xe3) == none, "Orphan release");
    check(sample(7, 0x42, 0xe3) == none, "Orphan hold");
    check(sample(7, 2, 0xe3) == none, "Wait for release");
    check(sample(7, 0x42, 0xe3) == none, "Hold preserves press");
    check(sample(7, 0x22, 0xe3) == di2::PaddleTap{7, 2, 3, true}, "X tap reports both codes");
    check(sample(7, 0x22, 0xe3) == none, "Duplicate release");
    check(sample(0, 0xe5, 4) == none, "Y press");
    check(sample(0, 0xe5, 0x24) == di2::PaddleTap{0, 5, 4, false}, "Y tap preserves X/Y order");

    check(sample(7, 2, 3) == conflict, "Simultaneous press");
    check(sample(7, 0x82, 0xe3) == conflict, "Unknown state");
    check(sample(7, 2, 0xe3) == none && sample(7, 0x22, 0xff) == conflict, "Missing sample");
    check(sample(7, 2, 0xe3) == none && sample(7, 0x22, 0xe4) == conflict, "Idle code changed");
    check(sample(7, 2, 0xe3) == none && sample(7, 0xe2, 0x23) == conflict, "Wrong release");
    check(sample(7, 2, 0xe3) == none && sample(0, 0x22, 0xe3) == conflict, "Wrong slot");
    check(sample(7, 0x22, 0xe3) == none, "Conflict clears the pending tap");
    check(sample(7, 2, 0xe3) == none, "Start a new tap");
    constexpr std::array<std::uint8_t, 3> other{0x33, 0x41, 0x22};
    constexpr std::array<std::uint8_t, 3> truncated{0x33, 0x41, 0x18};
    check(reader.receive(other) == none, "Ignore other traffic");
    check(reader.receive(truncated) == std::unexpected(di2::ParseError::invalid_length),
          "Truncated switch event invalidates a pending tap");
    check(sample(7, 0x22, 0xe3) == none, "Do not combine reports across a broken tap");
}

} // namespace

int main() {
    battery();
    gears();
    shifter_cells();
    switch_reports();
    paddle_taps();
}
