#pragma once

#include <array>
#include <cstdint>
#include <optional>
#include <span>

namespace di2 {

// Offline comparison of Cyclist's internal commands. No Bluetooth framing or transport.
enum class FrontAction { up, next };
enum class TrialResult { incomplete, conflict, response_matches };

class SwitchTrial {
  public:
    // The slot identifies the paired lever. The wireless unit has a separate destination.
    static std::optional<SwitchTrial> start(std::uint8_t slot, std::uint8_t live_x,
                                            std::uint8_t live_y, FrontAction target) noexcept;
    [[nodiscard]] std::array<std::uint8_t, 9> expected_request() const noexcept;

    // Feed the isolated request, switch report and version event from one operation, in order.
    void observe(std::span<const std::uint8_t> event) noexcept;
    void interrupt() noexcept;
    [[nodiscard]] TrialResult result() const noexcept;

  private:
    SwitchTrial(std::uint8_t slot, FrontAction target) : slot_(slot), target_(target) {}
    enum class Stage { request, report, version, matched, conflict };
    Stage stage_ = Stage::request;
    std::uint8_t slot_;
    FrontAction target_;
};

} // namespace di2
