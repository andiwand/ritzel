#include <di2/switch_trial.hpp>
#include <di2/telemetry.hpp>

#include <algorithm>

namespace di2 {
namespace {
// Cyclist uses separate values for wireless events and stored conditions.
constexpr std::optional<std::uint8_t> setting(std::uint8_t live) noexcept {
    switch (live) {
    case 2: // Front up
    case 3: // Front down
    case 4: // Rear up
    case 5: // Rear down
        return live - 2;
    case 9: // RD function
        return 16;
    case 15: // Front Shift Next
        return 18;
    case 20: // D-FLY 1–4
    case 21:
    case 22:
    case 23:
        return live - 10;
    default:
        return std::nullopt;
    }
}

std::array<std::uint8_t, 10> paddle(LeverReading lever, bool pressed_x, bool released) noexcept {
    const auto active = released ? 0x20 : 0;
    const auto a = static_cast<std::uint8_t>((pressed_x ? active : 0xe0) | lever.live_x);
    const auto b = static_cast<std::uint8_t>((pressed_x ? 0xe0 : active) | lever.live_y);
    return {0x33, 0x41, 0x18, lever.slot, a, b, 0xe0, 0xe0, 1, 0xff};
}
} // namespace

std::optional<std::array<std::uint8_t, 10>> lever_request(std::uint8_t slot) noexcept {
    if (slot > 3) {
        return std::nullopt;
    }
    return std::array<std::uint8_t, 10>{0, 0x13, 0x41, 0x20, slot, 1, 3, 0, 0, 0};
}

std::optional<LeverReading>
read_lever(std::uint8_t slot, std::span<const std::span<const std::uint8_t>> events) noexcept {
    const auto request = lever_request(slot);
    const std::array<std::uint8_t, 10> version{0x33, 0x41, 0x22, slot, 3, 3, 0x43, 0, 0, 0xff};
    if (!request || events.size() != 4 || !std::ranges::equal(events[0], *request) ||
        !std::ranges::equal(events[2], version)) {
        return std::nullopt;
    }

    // Both levers reported idle C and S and the same two trailing bytes.
    constexpr std::array<std::uint8_t, 4> tail{0xe0, 0xe0, 1, 0xff};
    for (const auto report : {events[1], events[3]}) {
        if (report.size() != 10 || !std::ranges::equal(report.last(4), tail)) {
            return std::nullopt;
        }
    }
    PaddleReader reader;
    if (!reader.receive(events[1])) {
        return std::nullopt;
    }
    const auto tap = reader.receive(events[3]).value_or(std::nullopt);
    if (!tap || tap->slot != slot) {
        return std::nullopt;
    }
    return LeverReading{slot, tap->x, tap->y};
}

std::optional<SwitchTrial> SwitchTrial::plan(LeverReading before, LeverReading after) noexcept {
    const bool changed_x = before.live_x != after.live_x;
    const bool changed_y = before.live_y != after.live_y;
    const auto x = setting(after.live_x);
    const auto y = setting(after.live_y);
    if (before.slot > 3 || before.slot != after.slot || changed_x == changed_y ||
        !setting(before.live_x) || !setting(before.live_y) || !x || !y) {
        return std::nullopt;
    }
    // A, B, C, S in order. C and S are unused (15) on both ST-R7170 levers.
    const auto xy = static_cast<std::uint8_t>(((*x & 15) << 4) | (*y & 15));
    const auto high = static_cast<std::uint8_t>(((*x >> 4) << 6) | ((*y >> 4) << 4));
    return SwitchTrial(before, after,
                       {0, 0x13, 0x41, 0x20, before.slot, 1, 0x11, xy, 0xff, high, 0});
}

std::optional<SwitchTrial> SwitchTrial::start(std::uint8_t slot, std::uint8_t live_x,
                                              std::uint8_t live_y, FrontAction target) noexcept {
    const bool change = live_x == 2 && target == FrontAction::next;
    const bool restore = live_x == 15 && target == FrontAction::up;
    if (live_y != 3 || !(change || restore)) {
        return std::nullopt;
    }
    const std::uint8_t next_x = change ? 15 : 2;
    return plan({slot, live_x, live_y}, {slot, next_x, live_y});
}

std::array<std::uint8_t, 11> SwitchTrial::expected_request() const noexcept {
    return request_;
}

void SwitchTrial::observe(std::span<const std::uint8_t> event) noexcept {
    // The write reply echoes the packed settings. A read has version bytes here instead.
    const std::array<std::uint8_t, 10> echo{0x33, 0x41,        0x22,        before_.slot, 3,
                                            0x11, request_[7], request_[8], request_[9],  0xff};
    if (stage_ == Stage::request && std::ranges::equal(event, request_)) {
        stage_ = Stage::press;
    } else if (stage_ == Stage::press) {
        pressed_x_ = std::ranges::equal(event, paddle(before_, true, false));
        if (!pressed_x_ && !std::ranges::equal(event, paddle(before_, false, false))) {
            interrupt();
            return;
        }
        stage_ = Stage::echo;
    } else if (stage_ == Stage::echo && std::ranges::equal(event, echo)) {
        stage_ = Stage::release;
    } else if (stage_ == Stage::release &&
               std::ranges::equal(event, paddle(after_, pressed_x_, true))) {
        stage_ = Stage::matched;
    } else {
        stage_ = Stage::conflict;
    }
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
