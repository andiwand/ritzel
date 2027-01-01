#include <di2/switch_trial.hpp>

#include <array>
#include <cstddef>
#include <cstdint>
#include <cstdlib>
#include <iostream>
#include <span>
#include <string_view>

namespace {
using Event = std::array<std::uint8_t, 9>;
using di2::FrontAction;
using di2::SwitchTrial;
using di2::TrialResult;

void check(bool passed, std::string_view message) {
    if (!passed) {
        std::cerr << message << '\n';
        std::exit(EXIT_FAILURE);
    }
}

// Synthetic Cyclist command data, without BLE framing.
constexpr Event change{0x41, 0x20, 1, 1, 0x11, 0x21, 0xff, 0x40, 0};
constexpr Event restore{0x41, 0x20, 1, 1, 0x11, 0x01, 0xff, 0x00, 0};
constexpr Event changed{0x41, 0x18, 1, 0xef, 0x03, 0xff, 0xff, 1, 0};
constexpr Event restored{0x41, 0x18, 1, 0x02, 0xe3, 0xff, 0xff, 1, 0};
constexpr Event version{0x41, 0x22, 1, 0, 3, 0x43, 0, 0, 0};

void round_trip() {
    auto apply = SwitchTrial::start(1, 2, 3, FrontAction::next);
    auto undo = SwitchTrial::start(1, 15, 3, FrontAction::up);
    check(apply && apply->expected_request() == change, "Change keeps Y, C and S");
    check(undo && undo->expected_request() == restore, "Restore encodes the original condition");
    for (const auto& event : {change, changed, version}) {
        apply->observe(event);
    }
    for (const auto& event : {restore, restored, version}) {
        undo->observe(event);
    }
    check(apply->result() == TrialResult::response_matches &&
              undo->result() == TrialResult::response_matches,
          "Both responses match");
    apply->observe(version);
    check(apply->result() == TrialResult::conflict, "Ambiguous extra response");
    check(!SwitchTrial::start(4, 2, 3, FrontAction::next), "Slot outside pairing table");
    check(!SwitchTrial::start(0, 2, 5, FrontAction::next), "Unexpected Y");
    check(!SwitchTrial::start(0, 18, 3, FrontAction::up), "Setting code in a live report");
    check(!SwitchTrial::start(0, 2, 3, FrontAction::up), "No change");
}

void interrupted() {
    constexpr std::array events{change, changed, version};
    for (std::size_t i = 0; i < events.size(); ++i) {
        auto trial = SwitchTrial::start(1, 2, 3, FrontAction::next).value();
        for (std::size_t j = 0; j < i; ++j) {
            trial.observe(events[j]);
        }
        check(trial.result() == TrialResult::incomplete, "No early match");
        auto lost = trial;
        lost.interrupt();
        for (const auto& event : events) {
            lost.observe(event);
        }
        check(lost.result() == TrialResult::conflict, "No automatic restart after link loss");
        for (std::size_t n = 0; n < events[i].size(); ++n) {
            auto truncated = trial;
            truncated.observe(std::span(events[i]).first(n));
            check(truncated.result() == TrialResult::conflict, "Truncated event");
        }
        auto stale = trial;
        stale.observe(events[(i + 1) % events.size()]);
        check(stale.result() == TrialResult::conflict, "Out-of-order event");
        for (std::size_t n = 0; n < events[i].size(); ++n) {
            if ((i == 1 && n >= 7) || (i == 2 && (n == 3 || n >= 7))) {
                continue; // Uninterpreted fields.
            }
            auto wrong = trial;
            auto event = events[i];
            event[n] ^= 1;
            wrong.observe(event);
            check(wrong.result() == TrialResult::conflict, "Changed target, setting or version");
        }
    }
}

void paddle_states() {
    for (int x = 0; x < 8; ++x) {
        for (int y = 0; y < 8; ++y) {
            auto trial = SwitchTrial::start(1, 2, 3, FrontAction::next).value();
            auto report = changed;
            report[3] = static_cast<std::uint8_t>((x << 5) | 15);
            report[4] = static_cast<std::uint8_t>((y << 5) | 3);
            trial.observe(change);
            trial.observe(report);
            trial.observe(version);
            const bool valid = (x == 7 && y < 3) || (y == 7 && x < 3);
            check(trial.result() == (valid ? TrialResult::response_matches : TrialResult::conflict),
                  "Require one active paddle and one idle paddle");
        }
    }
}
} // namespace

int main() {
    round_trip();
    interrupted();
    paddle_states();
}
