#include <di2/telemetry.hpp>

#include <cstddef>

namespace di2 {
namespace {
constexpr bool switch_prefix(std::span<const std::uint8_t> value) noexcept {
    return value.size() >= 3 && value[0] == 0x33 && value[1] == 0x41 && value[2] == 0x18;
}

constexpr bool plausible(GearPosition gear, std::uint8_t max_count) noexcept {
    return gear.number >= 1 && gear.number <= gear.count && gear.count <= max_count;
}

} // namespace

std::expected<std::uint8_t, ParseError>
parse_battery(std::span<const std::uint8_t> value) noexcept {
    if (value.size() != 1) {
        return std::unexpected(ParseError::invalid_length);
    }
    if (value.front() > 100) {
        return std::unexpected(ParseError::invalid_value);
    }
    return value.front();
}

std::expected<Gears, ParseError> parse_gears(std::span<const std::uint8_t> value) noexcept {
    if (value.size() != 17) {
        return std::unexpected(ParseError::invalid_length);
    }

    if (value.front() != 0) {
        return std::unexpected(ParseError::invalid_value);
    }

    // Zero-based byte offsets and provisional limits are documented in spec/telemetry.md.
    const GearPosition rear{value[5], value[6]};
    if (!plausible(rear, 14)) {
        return std::unexpected(ParseError::invalid_value);
    }

    Gears result{rear, std::nullopt};
    const GearPosition front{value[3], value[4]};
    if (plausible(front, 3)) {
        result.unverified_front = front;
    }
    return result;
}

std::expected<ShifterCells, ParseError>
parse_shifter_cells(std::span<const std::uint8_t> value) noexcept {
    if (value.size() != 6) {
        return std::unexpected(ParseError::invalid_length);
    }
    if (value[0] != 0x06) {
        return std::unexpected(ParseError::invalid_value);
    }
    const auto find = [value](std::uint8_t side) -> std::optional<ShifterCell> {
        std::optional<ShifterCell> result;
        for (std::uint8_t slot = 0; slot < 4; ++slot) {
            if (value[slot + 1] != side) {
                continue;
            }
            if (result) {
                return std::nullopt;
            }
            const auto level = static_cast<std::uint8_t>((value[5] >> (2 * slot)) & 3);
            result = ShifterCell{slot, level};
        }
        return result;
    };
    return ShifterCells{find(0x11), find(0x12)};
}

std::expected<SwitchReport, ParseError>
parse_switch_report(std::span<const std::uint8_t> value) noexcept {
    if (value.size() != 10) {
        return std::unexpected(ParseError::invalid_length);
    }
    if (!switch_prefix(value)) {
        return std::unexpected(ParseError::invalid_value);
    }

    SwitchReport report{value[3], {}};
    for (std::size_t i = 0; i < report.switches.size(); ++i) {
        const auto sample = value[4 + i];
        if (sample != 0xff) {
            report.switches[i] = SwitchSample{static_cast<std::uint8_t>(sample & 0x1f),
                                              static_cast<std::uint8_t>(sample >> 5)};
        }
    }
    return report;
}

std::expected<std::optional<PaddleTap>, ParseError>
PaddleReader::receive(std::span<const std::uint8_t> value) noexcept {
    const auto report = parse_switch_report(value);
    if (!report) {
        // A malformed switch report breaks the tap. Other notification types can interleave.
        if (pending_ && switch_prefix(value)) {
            pending_.reset();
            return std::unexpected(report.error());
        }
        return std::nullopt;
    }

    const auto& x = report->switches[0];
    const auto& y = report->switches[1];
    constexpr std::uint8_t pressed = 0, released = 1, held = 2, idle = 7;
    if (!x || !y || (x->state_code == idle && y->state_code == idle)) {
        if (!pending_) {
            return std::nullopt;
        }
        pending_.reset();
        return std::unexpected(ParseError::invalid_value);
    }
    const bool active_x = x->state_code != idle;
    const auto state = active_x ? x->state_code : y->state_code;
    const PaddleTap tap{report->slot, x->function_code, y->function_code, active_x};
    if ((active_x && y->state_code != idle) || state > held || (pending_ && *pending_ != tap)) {
        pending_.reset();
        return std::unexpected(ParseError::invalid_value);
    }
    if (state == pressed) {
        pending_ = tap;
    } else if (state == released && pending_) {
        pending_.reset();
        return tap;
    }
    return std::nullopt;
}

} // namespace di2
