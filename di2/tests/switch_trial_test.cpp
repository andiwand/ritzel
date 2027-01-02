#include <di2/switch_trial.hpp>

#include <algorithm>
#include <array>
#include <cstddef>
#include <cstdint>
#include <cstdlib>
#include <iostream>
#include <span>
#include <string_view>
#include <vector>

namespace {
using di2::FrontAction;
using di2::SwitchTrial;
using di2::TrialResult;
using Event = std::span<const std::uint8_t>;

void check(bool passed, std::string_view message) {
    if (!passed) {
        std::cerr << message << '\n';
        std::exit(EXIT_FAILURE);
    }
}

// Cyclist 5.4.8, RD-R7150, ST-R7170-L. See spec/backup.md.
constexpr std::array<std::uint8_t, 11> change{0, 0x13, 0x41, 0x20, 1, 1, 0x11, 0x21, 0xff, 0x40, 0};
constexpr std::array<std::uint8_t, 11> restore{0, 0x13, 0x41, 0x20, 1, 1, 0x11, 0x01, 0xff, 0, 0};
using Reply = std::array<std::uint8_t, 10>;
constexpr Reply press_up{0x33, 0x41, 0x18, 1, 0xe2, 0x03, 0xe0, 0xe0, 1, 0xff};
constexpr Reply echo_next{0x33, 0x41, 0x22, 1, 3, 0x11, 0x21, 0xff, 0x40, 0xff};
constexpr Reply release_next{0x33, 0x41, 0x18, 1, 0xef, 0x23, 0xe0, 0xe0, 1, 0xff};
constexpr Reply press_next{0x33, 0x41, 0x18, 1, 0xef, 0x03, 0xe0, 0xe0, 1, 0xff};
constexpr Reply echo_up{0x33, 0x41, 0x22, 1, 3, 0x11, 0x01, 0xff, 0, 0xff};
constexpr Reply release_up{0x33, 0x41, 0x18, 1, 0xe2, 0x23, 0xe0, 0xe0, 1, 0xff};
constexpr Reply version{0x33, 0x41, 0x22, 1, 3, 3, 0x43, 0, 0, 0xff};

void readback() {
    constexpr Reply request{0, 0x13, 0x41, 0x20, 1, 1, 3, 0, 0, 0};
    constexpr Reply press{0x33, 0x41, 0x18, 1, 2, 0xe3, 0xe0, 0xe0, 1, 0xff};
    constexpr Reply release{0x33, 0x41, 0x18, 1, 0x22, 0xe3, 0xe0, 0xe0, 1, 0xff};
    const std::array<Event, 4> events{request, press, version, release};
    check(di2::read_lever(1, events) == di2::LeverReading{1, 2, 3}, "Measured left lever read");
    check(di2::lever_request(1) == request && !di2::lever_request(4), "Bounded version request");
    const std::array<Event, 4> via_y{request, press_up, version, release_up};
    check(di2::read_lever(1, via_y) == di2::LeverReading{1, 2, 3}, "Same values on a Y tap");
    check(!di2::read_lever(0, events), "Wrong lever requested");
    for (std::size_t i = 0; i < events.size(); ++i) {
        check(!di2::read_lever(1, std::span(events).first(i)), "Interrupted read");
        auto wrong = events;
        auto frame = Reply{};
        std::ranges::copy(events[i], frame.begin());
        frame[i == 0 ? 4 : 3] = 0;
        wrong[i] = frame;
        check(!di2::read_lever(1, wrong), "Mixed pairing positions");
        for (std::size_t n = 0; n < events[i].size(); ++n) {
            wrong[i] = events[i].first(n);
            check(!di2::read_lever(1, wrong), "Truncated read");
        }
    }
    auto other = events;
    other[2] = echo_next;
    check(!di2::read_lever(1, other), "Write echo instead of version");
    auto changed = release;
    changed[4] = 0x2f;
    other = events;
    other[3] = changed;
    check(!di2::read_lever(1, other), "Function changed during read");
}

void replay(SwitchTrial trial, const std::array<Event, 4>& events) {
    for (const auto event : events) {
        check(trial.result() == TrialResult::incomplete, "No early match");
        auto lost = trial;
        lost.interrupt();
        for (const auto later : events) {
            lost.observe(later);
        }
        check(lost.result() == TrialResult::conflict, "No restart after interruption");
        for (std::size_t n = 0; n < event.size(); ++n) {
            auto truncated = trial;
            truncated.observe(event.first(n));
            check(truncated.result() == TrialResult::conflict, "Truncated event");
            for (unsigned bit = 0; bit < 8; ++bit) {
                auto wrong = trial;
                std::vector<std::uint8_t> altered(event.begin(), event.end());
                altered[n] ^= static_cast<std::uint8_t>(1U << bit);
                wrong.observe(altered);
                check(wrong.result() == TrialResult::conflict, "Unexpected bit");
            }
        }
        auto read = trial;
        read.observe(version);
        check(read.result() == TrialResult::conflict, "Read reply in write sequence");
        trial.observe(event);
    }
    check(trial.result() == TrialResult::response_matches, "Matching exchange");
    trial.observe(events.back());
    check(trial.result() == TrialResult::conflict, "Duplicate release");
}

void all_buttons() {
    // Independent pairs from Cyclist's SwitchCondition model. See spec/backup.md.
    constexpr std::array<std::uint8_t, 10> live{2, 3, 4, 5, 9, 15, 20, 21, 22, 23};
    constexpr std::array<std::uint8_t, 10> stored{0, 1, 2, 3, 16, 18, 10, 11, 12, 13};
    for (std::uint8_t slot = 0; slot < 4; ++slot) {
        for (std::size_t x = 0; x < live.size(); ++x) {
            for (std::size_t y = 0; y < live.size(); ++y) {
                const di2::LeverReading after{slot, live[x], live[y]};
                const auto xy = static_cast<std::uint8_t>((stored[x] % 16) * 16 + stored[y] % 16);
                const auto high =
                    static_cast<std::uint8_t>((stored[x] / 16) * 64 + (stored[y] / 16) * 16);
                const std::array<std::uint8_t, 11> expected{0,    0x13, 0x41, 0x20, slot, 1,
                                                            0x11, xy,   0xff, high, 0};
                for (auto old : live) {
                    for (bool edit_x : {false, true}) {
                        auto before = after;
                        (edit_x ? before.live_x : before.live_y) = old;
                        const auto trial = SwitchTrial::plan(before, after);
                        check(trial.has_value() == (before != after), "Exactly one edit");
                        if (trial)
                            check(trial->expected_request() == expected, "Packed X and Y");
                    }
                }
            }
        }
    }
    check(!SwitchTrial::plan({1, 2, 3}, {1, 4, 5}), "Two edits");
    check(!SwitchTrial::plan({1, 2, 3}, {0, 2, 5}), "Pairing changed");
    check(!SwitchTrial::plan({4, 2, 3}, {4, 2, 5}), "Unknown pairing");
    for (auto code : std::array<std::uint8_t, 9>{0, 1, 13, 14, 18, 19, 24, 31, 255}) {
        check(!SwitchTrial::plan({0, 5, 4}, {0, 5, code}), "Unknown new Y");
        check(!SwitchTrial::plan({0, code, 4}, {0, 5, 4}), "Unknown old X");
    }

    // Synthetic right Y change to RD function. The rider presses X.
    constexpr std::array<std::uint8_t, 11> request{0,    0x13, 0x41, 0x20, 0, 1,
                                                   0x11, 0x30, 0xff, 0x10, 0};
    constexpr Reply press{0x33, 0x41, 0x18, 0, 5, 0xe4, 0xe0, 0xe0, 1, 0xff};
    constexpr Reply echo{0x33, 0x41, 0x22, 0, 3, 0x11, 0x30, 0xff, 0x10, 0xff};
    constexpr Reply release{0x33, 0x41, 0x18, 0, 0x25, 0xe9, 0xe0, 0xe0, 1, 0xff};
    replay(SwitchTrial::plan({0, 5, 4}, {0, 5, 9}).value(), {request, press, echo, release});
}
} // namespace

int main() {
    readback();
    all_buttons();
    replay(SwitchTrial::start(1, 2, 3, FrontAction::next).value(),
           {change, press_up, echo_next, release_next});
    replay(SwitchTrial::start(1, 15, 3, FrontAction::up).value(),
           {restore, press_next, echo_up, release_up});
    // The Mac saw X pressed and released. Echo and padding come from the Cyclist fixture.
    constexpr Reply press_x{0x33, 0x41, 0x18, 1, 15, 0xe3, 0xe0, 0xe0, 1, 0xff};
    constexpr Reply release_x{0x33, 0x41, 0x18, 1, 0x22, 0xe3, 0xe0, 0xe0, 1, 0xff};
    replay(SwitchTrial::start(1, 15, 3, FrontAction::up).value(),
           {restore, press_x, echo_up, release_x});
    auto mixed = SwitchTrial::start(1, 15, 3, FrontAction::up).value();
    for (const auto event : std::array<Event, 4>{restore, press_x, echo_up, release_up}) {
        mixed.observe(event);
    }
    check(mixed.result() == TrialResult::conflict, "Cannot release a different paddle");
    check(!SwitchTrial::start(4, 2, 3, FrontAction::next), "Slot outside pairing table");
    check(!SwitchTrial::start(0, 2, 5, FrontAction::next), "Unexpected Y");
    check(!SwitchTrial::start(0, 18, 3, FrontAction::up), "Setting code in a live report");
    check(!SwitchTrial::start(0, 2, 3, FrontAction::up), "No change");
}
