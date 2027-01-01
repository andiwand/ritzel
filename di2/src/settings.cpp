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

namespace {
bool valid_limit(std::uint8_t value) {
    return value == 2 || value == 3 || value == 0xff;
}

std::string limit(std::uint8_t value) {
    return value == 0xff ? "No limit" : std::to_string(value);
}

std::optional<Setting> unit_value(int tag, std::uint8_t a, std::uint8_t b) {
    switch (tag) {
    case 0x0a14:
    case 0x0b14: {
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
        if (valid_limit(a) && valid_limit(b)) {
            return Setting{"Multi-shift limits", limit(a) + " / " + limit(b)};
        }
        break;
    case 0x0b6c:
        if (a <= 15) {
            return Setting{"Multi-shift mask", std::to_string(a)};
        }
        break;
    case 0x4054: {
        constexpr std::array modes{"Off", "ANT", "Bluetooth LE", "ANT/Bluetooth LE"};
        if (a < modes.size()) {
            return Setting{"Wireless", modes[a]};
        }
        break;
    }
    default:
        break;
    }
    return std::nullopt;
}
} // namespace

std::optional<Setting> parse_unit_reply(std::span<const std::uint8_t> reply) {
    if (reply.size() != 3 && reply.size() != 4) {
        return std::nullopt;
    }
    const auto tag = (reply[0] << 8) | reply[1];
    const auto a = reply[2];
    const bool gearing = tag == 0x0ab4 || tag == 0x0bb4;
    const bool pair = gearing || tag == 0x0a14 || tag == 0x0b14 || tag == 0x0b64;
    if (pair != (reply.size() == 4)) {
        return std::nullopt;
    }
    const std::uint8_t b = pair ? reply[3] : 0;
    if (!gearing) {
        return unit_value(tag, a, b);
    }
    // Cyclist combines the two parameters with a four-bit shift.
    if (a > 15 || b > 15) {
        return std::nullopt;
    }
    const auto pattern = static_cast<std::uint8_t>(a | (b << 4));
    const bool front = tag == 0x0ab4;
    const auto label = front ? chainrings(pattern, 0) : cassette(pattern, 0);
    if (label.empty()) {
        return std::nullopt;
    }
    return Setting{front ? "Chainrings" : "Cassette", std::string(label)};
}

std::optional<Setting> parse_unit_write(std::span<const std::uint8_t> command) {
    if (command.size() == 3 && command[0] == 0x40 && command[1] == 0x50) {
        return unit_value(0x4054, command[2], 0);
    }
    if (command.size() != 6 || command[0] != 0x0b || command[4] != 0 || command[5] != 0) {
        return std::nullopt;
    }
    if (command[1] == 0x60) {
        return unit_value(0x0b64, command[2], command[3]);
    }
    if (command[3] != 0 || (command[1] != 0x50 && command[1] != 0x68)) {
        return std::nullopt;
    }
    return unit_value(command[1] == 0x50 ? 0x0b54 : 0x0b6c, command[2], 0);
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
    case 0x2610:
    case 0x2640:
        if (a <= 100) {
            // Neither tag is confirmed as the standard battery level.
            return Setting{tag == 0x2610 ? "Battery 26 10" : "Battery 26 40", std::to_string(a)};
        }
        break;
    }
    // A setup FF may be missing even when an explicit reply would mean -1 or no limit.
    if (tag == 0x0b64 && b == 0xff) {
        return std::nullopt;
    }
    return unit_value(tag, a, b);
}

} // namespace di2
