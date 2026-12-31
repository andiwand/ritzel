#include <di2/telemetry.hpp>

namespace di2 {
namespace {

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

} // namespace di2
