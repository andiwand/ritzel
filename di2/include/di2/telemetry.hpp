#pragma once

#include <cstdint>
#include <expected>
#include <optional>
#include <span>

namespace di2 {

enum class ParseError { invalid_length, invalid_value };

struct GearPosition {
    std::uint8_t number;
    std::uint8_t count;

    bool operator==(const GearPosition&) const = default;
};

struct Gears {
    GearPosition rear;
    // The front fields are a hypothesis until checked on a two-chainring bike.
    std::optional<GearPosition> unverified_front;
};

// Standard Battery Level characteristic (2A19), in percent.
[[nodiscard]] std::expected<std::uint8_t, ParseError>
parse_battery(std::span<const std::uint8_t> value) noexcept;

// Shimano 2AC1. Other notification lengths do not provide a known gear reading.
[[nodiscard]] std::expected<Gears, ParseError>
parse_gears(std::span<const std::uint8_t> value) noexcept;

} // namespace di2
