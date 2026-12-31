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

} // namespace

int main() {
    battery();
    gears();
}
