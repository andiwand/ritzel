#include <di2/settings.hpp>

#include <array>

namespace di2 {

std::string_view shift_mode(std::uint8_t code) {
    switch (code) {
    case 0:
        return "Manual";
    case 5:
        return "S1";
    case 6:
        return "S2";
    default:
        return {};
    }
}

std::string_view chainrings(std::uint8_t low, std::uint8_t high) {
    if (high != 0) {
        return {};
    }
    switch (low) {
    case 5:
        return "52 - 36T";
    case 6:
        return "50 - 34T";
    case 11:
        return "46 - 36T";
    default:
        return {};
    }
}

std::string_view cassette(std::uint8_t low, std::uint8_t high) {
    if (high != 0) {
        return {};
    }
    switch (low) {
    case 18:
        return "11 - 34T";
    case 20:
        return "11 - 36T";
    default:
        return {};
    }
}

std::optional<Setting> parse_setting(std::span<const std::uint8_t> frame) {
    if (frame.size() != 10 || frame[0] != 0 || frame[3] == 0xff) {
        return std::nullopt;
    }
    const auto tag = (frame[1] << 8) | frame[2];
    const auto a = frame[3];
    const auto b = frame[4];
    // Only the parameters defined for each tag are meaningful. See spec/settings.md.
    switch (tag) {
    case 0x0b00:
        if (const auto label = shift_mode(a); !label.empty()) {
            return Setting{"Active shift mode", std::string(label)};
        }
        break;
    case 0x0a08:
    case 0x0b08: {
        const bool front = tag == 0x0a08;
        if (a >= 1 && a <= (front ? 2 : 12)) {
            return Setting{front ? "Front position" : "Rear position", std::to_string(a)};
        }
        break;
    }
    case 0x0a18:
    case 0x0b18: {
        const bool front = tag == 0x0a18;
        if (a == 1 && b == (front ? 2 : 12)) {
            return Setting{front ? "Front positions" : "Rear positions",
                           front ? "1 to 2" : "1 to 12"};
        }
        break;
    }
    case 0x0a14:
    case 0x0b14: {
        // FF also means missing in setup. Do not infer an offset of -1.
        const int offset = static_cast<std::int8_t>(a);
        if (b == 18 && offset >= -18 && offset <= 18) {
            return Setting{tag == 0x0a14 ? "Front adjustment" : "Rear adjustment",
                           std::to_string(offset)};
        }
        break;
    }
    case 0x0b54: {
        constexpr std::array speeds{"Very slow", "Slow", "Normal", "Fast", "Very fast"};
        if (a >= 1 && a <= speeds.size()) {
            return Setting{"Interval", speeds[a - 1]};
        }
        break;
    }
    case 0x0b64:
        // Never collapse two limits into Cyclist's single visible value.
        if ((a == 2 || a == 3) && (b == 2 || b == 3)) {
            return Setting{"Multi-shift limits", std::to_string(a) + " / " + std::to_string(b)};
        }
        break;
    case 0x0b6c:
        if (a <= 15) {
            return Setting{"Multi-shift mask", std::to_string(a)};
        }
        break;
    case 0x0b20: {
        const int low = static_cast<std::int8_t>(a);
        if (low >= -18 && low < 0 && b > 0 && b <= 18) {
            return Setting{"Rear adjustment range",
                           std::to_string(low) + " to " + std::to_string(b)};
        }
        break;
    }
    case 0x0ab0:
        if (const auto label = chainrings(a, b); !label.empty()) {
            return Setting{"Chainrings", std::string(label)};
        }
        break;
    case 0x0bb0:
        if (const auto label = cassette(a, b); !label.empty()) {
            return Setting{"Cassette", std::string(label)};
        }
        break;
    case 0x4054: {
        constexpr std::array modes{"Off", "ANT", "Bluetooth LE", "ANT/Bluetooth LE"};
        if (a < modes.size()) {
            return Setting{"Wireless", modes[a]};
        }
        break;
    }
    case 0x2610:
    case 0x2640:
        if (a <= 100) {
            // Neither tag is confirmed as the standard battery level.
            return Setting{tag == 0x2610 ? "Battery 26 10" : "Battery 26 40", std::to_string(a)};
        }
        break;
    }
    return std::nullopt;
}

} // namespace di2
