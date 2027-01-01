#include <di2/switch_trial.hpp>

#include <algorithm>

namespace di2 {
namespace {
// A condition in Cyclist's settings model and its wireless event have different codes.
struct Function {
    std::uint8_t setting;
    std::uint8_t live;
};
constexpr Function up{0, 2}, down{1, 3}, next{18, 15};
constexpr std::uint8_t unused = 15;

bool one_active(std::uint8_t x, std::uint8_t y) noexcept {
    constexpr int held = 2, idle = 7;
    const int a = x >> 5, b = y >> 5;
    return (a <= held && b == idle) || (a == idle && b <= held);
}
} // namespace

std::optional<SwitchTrial> SwitchTrial::start(std::uint8_t slot, std::uint8_t live_x,
                                              std::uint8_t live_y, FrontAction target) noexcept {
    const bool change = live_x == up.live && target == FrontAction::next;
    const bool restore = live_x == next.live && target == FrontAction::up;
    if (slot > 3 || live_y != down.live || !(change || restore)) {
        return std::nullopt;
    }
    return SwitchTrial(slot, target);
}

std::array<std::uint8_t, 9> SwitchTrial::expected_request() const noexcept {
    // Two pairs of low nibbles, then two high bits per condition in A, B, C, S order.
    const auto x = (target_ == FrontAction::next ? next : up).setting;
    const auto xy = static_cast<std::uint8_t>(((x & 15) << 4) | down.setting);
    constexpr std::uint8_t cs = (unused << 4) | unused;
    const auto high = static_cast<std::uint8_t>((x >> 4) << 6);
    return {0x41, 0x20, slot_, 1, 0x11, xy, cs, high, 0};
}

void SwitchTrial::observe(std::span<const std::uint8_t> event) noexcept {
    if (stage_ == Stage::request && std::ranges::equal(event, expected_request())) {
        stage_ = Stage::report;
        return;
    }
    if (stage_ == Stage::report && event.size() == 9 && event[0] == 0x41 && event[1] == 0x18 &&
        event[2] == slot_ && one_active(event[3], event[4]) &&
        (event[3] & 31) == (target_ == FrontAction::next ? next : up).live &&
        (event[4] & 31) == down.live && event[5] == 0xff && event[6] == 0xff) {
        stage_ = Stage::version;
        return;
    }
    // Byte 4 is a read flag in Cyclist. We assume 3 for this synthetic 4.3.0 profile.
    if (stage_ == Stage::version && event.size() == 9 && event[0] == 0x41 && event[1] == 0x22 &&
        event[2] == slot_ && event[4] == 3 && event[5] == 0x43 && event[6] == 0) {
        stage_ = Stage::matched;
        return;
    }
    stage_ = Stage::conflict;
}

void SwitchTrial::interrupt() noexcept {
    stage_ = Stage::conflict;
}

TrialResult SwitchTrial::result() const noexcept {
    if (stage_ == Stage::matched) {
        return TrialResult::response_matches;
    }
    return stage_ == Stage::conflict ? TrialResult::conflict : TrialResult::incomplete;
}
} // namespace di2
