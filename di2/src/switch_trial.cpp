#include <di2/switch_trial.hpp>
#include <di2/telemetry.hpp>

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

std::array<std::uint8_t, 10> paddle(std::uint8_t slot, Function x, bool pressed_x,
                                    bool released) noexcept {
    const auto active = released ? 0x20 : 0;
    const auto a = static_cast<std::uint8_t>((pressed_x ? active : 0xe0) | x.live);
    const auto b = static_cast<std::uint8_t>((pressed_x ? 0xe0 : active) | down.live);
    return {0x33, 0x41, 0x18, slot, a, b, 0xe0, 0xe0, 1, 0xff};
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

std::optional<SwitchTrial> SwitchTrial::start(std::uint8_t slot, std::uint8_t live_x,
                                              std::uint8_t live_y, FrontAction target) noexcept {
    const bool change = live_x == up.live && target == FrontAction::next;
    const bool restore = live_x == next.live && target == FrontAction::up;
    if (slot > 3 || live_y != down.live || !(change || restore)) {
        return std::nullopt;
    }
    return SwitchTrial(slot, target);
}

std::array<std::uint8_t, 11> SwitchTrial::expected_request() const noexcept {
    // Two pairs of low nibbles, then two high bits per condition in A, B, C, S order.
    const auto x = (target_ == FrontAction::next ? next : up).setting;
    const auto xy = static_cast<std::uint8_t>(((x & 15) << 4) | down.setting);
    constexpr std::uint8_t cs = (unused << 4) | unused;
    const auto high = static_cast<std::uint8_t>((x >> 4) << 6);
    return {0, 0x13, 0x41, 0x20, slot_, 1, 0x11, xy, cs, high, 0};
}

void SwitchTrial::observe(std::span<const std::uint8_t> event) noexcept {
    const auto request = expected_request();
    const auto before = target_ == FrontAction::next ? up : next;
    const auto after = target_ == FrontAction::next ? next : up;
    // The write reply echoes the packed settings. A read has version bytes here instead.
    const std::array<std::uint8_t, 10> echo{0x33, 0x41,       0x22,       slot_,      3,
                                            0x11, request[7], request[8], request[9], 0xff};
    if (stage_ == Stage::request && std::ranges::equal(event, request)) {
        stage_ = Stage::press;
    } else if (stage_ == Stage::press) {
        pressed_x_ = std::ranges::equal(event, paddle(slot_, before, true, false));
        if (!pressed_x_ && !std::ranges::equal(event, paddle(slot_, before, false, false))) {
            interrupt();
            return;
        }
        stage_ = Stage::echo;
    } else if (stage_ == Stage::echo && std::ranges::equal(event, echo)) {
        stage_ = Stage::release;
    } else if (stage_ == Stage::release &&
               std::ranges::equal(event, paddle(slot_, after, pressed_x_, true))) {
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
