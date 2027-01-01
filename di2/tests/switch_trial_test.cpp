#include <di2/switch_trial.hpp>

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
            auto wrong = trial;
            std::vector<std::uint8_t> altered(event.begin(), event.end());
            altered[n] ^= 1;
            wrong.observe(altered);
            check(wrong.result() == TrialResult::conflict, "Unexpected byte");
        }
        auto read = trial;
        read.observe(version);
        check(read.result() == TrialResult::conflict, "Read reply in write sequence");
        trial.observe(event);
    }
    check(trial.result() == TrialResult::response_matches, "Measured exchange");
    trial.observe(events.back());
    check(trial.result() == TrialResult::conflict, "Duplicate release");
}
} // namespace

int main() {
    replay(SwitchTrial::start(1, 2, 3, FrontAction::next).value(),
           {change, press_up, echo_next, release_next});
    replay(SwitchTrial::start(1, 15, 3, FrontAction::up).value(),
           {restore, press_next, echo_up, release_up});
    check(!SwitchTrial::start(4, 2, 3, FrontAction::next), "Slot outside pairing table");
    check(!SwitchTrial::start(0, 2, 5, FrontAction::next), "Unexpected Y");
    check(!SwitchTrial::start(0, 18, 3, FrontAction::up), "Setting code in a live report");
    check(!SwitchTrial::start(0, 2, 3, FrontAction::up), "No change");
}
