#pragma once

#include <array>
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
    // Confirmed on one RD-R7150 with two chainrings.
    std::optional<GearPosition> unverified_front;
};

struct ShifterCell {
    std::uint8_t slot; // Index in the battery report, independent of the switch report.
    std::uint8_t level;

    bool operator==(const ShifterCell&) const = default;
};

struct ShifterCells {
    std::optional<ShifterCell> left;
    std::optional<ShifterCell> right;
};

struct SwitchSample {
    std::uint8_t function_code;
    std::uint8_t state_code;

    bool operator==(const SwitchSample&) const = default;
};

struct SwitchReport {
    std::uint8_t slot; // Pairing slot alone does not identify a lever's side.
    std::array<std::optional<SwitchSample>, 4> switches;
};

struct PaddleTap {
    std::uint8_t slot;
    std::uint8_t x;
    std::uint8_t y;
    bool pressed_x;

    bool operator==(const PaddleTap&) const = default;
};

// Use a fresh reader for each ST-R7170 session. Accept a tap only on a matching release.
class PaddleReader {
  public:
    [[nodiscard]] std::expected<std::optional<PaddleTap>, ParseError>
    receive(std::span<const std::uint8_t> value) noexcept;

  private:
    std::optional<PaddleTap> pending_;
};

// Standard Battery Level characteristic (2A19), in percent.
[[nodiscard]] std::expected<std::uint8_t, ParseError>
parse_battery(std::span<const std::uint8_t> value) noexcept;

// Shimano 2AC1. Other notification lengths do not provide a known gear reading.
[[nodiscard]] std::expected<Gears, ParseError>
parse_gears(std::span<const std::uint8_t> value) noexcept;

// Six-byte 2AC1 report. Missing and duplicate sides have no slot.
[[nodiscard]] std::expected<ShifterCells, ParseError>
parse_shifter_cells(std::span<const std::uint8_t> value) noexcept;

// A live 2AF9 event cannot establish a saved assignment.
[[nodiscard]] std::expected<SwitchReport, ParseError>
parse_switch_report(std::span<const std::uint8_t> value) noexcept;

} // namespace di2
