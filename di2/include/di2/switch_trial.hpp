#pragma once

#include <array>
#include <cstdint>
#include <optional>
#include <span>

namespace di2 {

struct LeverReading {
    std::uint8_t slot;
    std::uint8_t live_x;
    std::uint8_t live_y;
    bool operator==(const LeverReading&) const = default;
};

[[nodiscard]] std::optional<std::array<std::uint8_t, 10>> lever_request(std::uint8_t slot) noexcept;

// One isolated ST-R7170 4.3.0 read. The expected pairing position comes from the same session.
[[nodiscard]] std::optional<LeverReading>
read_lever(std::uint8_t slot, std::span<const std::span<const std::uint8_t>> events) noexcept;

// Validate one ST-R7170 exchange. Persistence needs a separate read.
enum class FrontAction { up, next };
enum class TrialResult { incomplete, conflict, response_matches };

class SwitchTrial {
  public:
    // Model a single X or Y change offline. The caller verifies side and firmware.
    static std::optional<SwitchTrial> plan(LeverReading before, LeverReading after) noexcept;

    // Restricted to the two left X transitions recorded on the bike.
    // The slot identifies the paired lever. The wireless unit has a separate destination.
    static std::optional<SwitchTrial> start(std::uint8_t slot, std::uint8_t live_x,
                                            std::uint8_t live_y, FrontAction target) noexcept;
    [[nodiscard]] std::array<std::uint8_t, 11> expected_request() const noexcept;

    // Feed the request, press, settings echo and matching release in order.
    void observe(std::span<const std::uint8_t> event) noexcept;
    void interrupt() noexcept;
    [[nodiscard]] TrialResult result() const noexcept;

  private:
    SwitchTrial(LeverReading before, LeverReading after, std::array<std::uint8_t, 11> request)
        : before_(before), after_(after), request_(request) {}
    enum class Stage { request, press, echo, release, matched, conflict };
    Stage stage_ = Stage::request;
    LeverReading before_, after_;
    std::array<std::uint8_t, 11> request_;
    bool pressed_x_ = false;
};

} // namespace di2
