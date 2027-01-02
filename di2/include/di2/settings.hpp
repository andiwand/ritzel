#pragma once

#include <cstdint>
#include <optional>
#include <span>
#include <string>
#include <string_view>

namespace di2 {

// Shared by gear notifications and setup readings. An empty label means unknown.
[[nodiscard]] std::string_view shift_mode(std::uint8_t code);
[[nodiscard]] std::string_view chainrings(std::uint8_t low, std::uint8_t high);
[[nodiscard]] std::string_view cassette(std::uint8_t low, std::uint8_t high);

// One recognized field. Never retain unknown parameters or padding.
struct Setting {
    std::string_view name;
    std::string value;
    bool operator==(const Setting&) const = default;
};

[[nodiscard]] std::optional<Setting> parse_setting(std::span<const std::uint8_t> frame);

// Offline Cyclist model. Read tag followed by exactly the meaningful reply parameters.
[[nodiscard]] std::optional<Setting> parse_unit_reply(std::span<const std::uint8_t> reply);

// Decode a recorded tag and parameters only. No transport header or destination.
[[nodiscard]] std::optional<Setting> parse_unit_write(std::span<const std::uint8_t> command);

// Offline only. A front request body and the corresponding reply parameters.
[[nodiscard]] std::optional<Setting> parse_front_exchange(std::span<const std::uint8_t> request,
                                                          std::span<const std::uint8_t> parameters);

// Only requests addressed to the wireless rear derailleur on the application slot.
struct RearQuery {
    std::string_view name;
    std::span<const std::uint8_t> request;
};

[[nodiscard]] std::span<const RearQuery> rear_queries();
[[nodiscard]] std::optional<Setting> parse_rear_response(std::span<const std::uint8_t> request,
                                                         std::span<const std::uint8_t> response);

} // namespace di2
