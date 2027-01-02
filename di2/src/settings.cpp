#include <di2/settings.hpp>

#include <algorithm>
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
    case 0x0a9c: {
        constexpr std::array labels{"Normal", "Slow", "Very slow"};
        if (a < labels.size()) {
            return Setting{"Front shift interval", labels[a]};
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

// Cyclist selects mode with bit 4 and direction with bit 0. Keep map families separate.
std::optional<Setting> map_row(std::span<const std::uint8_t> row, bool secondary) {
    const auto selector = row[2];
    const bool down = (selector & 1) != 0;
    if ((selector & 0xee) != 0 || row[3] != (down ? 2 : 1)) {
        return std::nullopt;
    }
    const std::size_t index = ((selector >> 4) * 2U) + (selector & 1U);
    // FE marks a relative semi-synchronized shift in the primary map.
    if (!secondary && row[4] == 0xfe && row[5] <= 4) {
        constexpr std::array offsets{"Semi 1 up", "Semi 1 down", "Semi 2 up", "Semi 2 down"};
        return Setting{offsets[index], std::to_string(row[5])};
    }
    if (row[4] < 1 || row[4] > 12 || row[5] < 1 || row[5] > 12) {
        return std::nullopt;
    }
    constexpr std::array primary{"Synchro 1 up", "Synchro 1 down", "Synchro 2 up",
                                 "Synchro 2 down"};
    constexpr std::array other{"Secondary 1 up", "Secondary 1 down", "Secondary 2 up",
                               "Secondary 2 down"};
    return Setting{secondary ? other[index] : primary[index],
                   std::to_string(row[4]) + " -> " + std::to_string(row[5])};
}

// Only accept the two row forms used by the 12-speed branch of setProhibitionData.
std::optional<Setting> position_rule(std::span<const std::uint8_t> row) {
    if ((row[2] != 1 && row[2] != 2) || row[3] != 2) {
        return std::nullopt;
    }
    const auto name = row[2] == 1 ? "Gear control front 1" : "Gear control front 2";
    if (row[4] == 0xff && row[5] == 0) {
        return Setting{name, "Max FF / substitute 0"};
    }
    if (row[2] == 1 && row[4] == 10 && row[5] == 2) {
        return Setting{name, "Max 10 / substitute 2"};
    }
    return std::nullopt;
}
} // namespace

std::optional<Setting> parse_unit_reply(std::span<const std::uint8_t> reply) {
    if (reply.size() == 6) {
        if (reply[0] == 0x32 && (reply[1] == 0xac || reply[1] == 0xec)) {
            return map_row(reply, reply[1] == 0xec);
        }
        if (reply[0] == 0x0b && reply[1] == 0x7c) {
            return position_rule(reply);
        }
        return std::nullopt;
    }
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
    if ((a > 15 && b != 0) || b > 15) {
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
    if (command.size() == 3 && command[0] == 0x0a && command[1] == 0x98) {
        return unit_value(0x0a9c, command[2], 0);
    }
    if (command.size() == 3 && (command[0] == 0x0a || command[0] == 0x0b) && command[1] == 0) {
        if (const auto label = shift_mode(command[2]); !label.empty()) {
            return Setting{"Active shift mode", std::string(label)};
        }
        return std::nullopt;
    }
    if (command.size() == 6) {
        if (command[0] == 0x0b && command[1] == 0x10 && command[4] == 0 && command[5] == 0) {
            return unit_value(0x0b14, command[2], command[3]);
        }
        if (command[0] == 0x32 && (command[1] == 0xa8 || command[1] == 0xe8)) {
            return map_row(command, command[1] == 0xe8);
        }
        if (command[0] == 0x0b && command[1] == 0x78) {
            return position_rule(command);
        }
    }
    if (command.size() == 4 && command[1] == 0xb0) {
        const auto a = command[2];
        const auto b = command[3];
        if ((command[0] == 0x0a && a <= 15 && b <= 15) || (command[0] == 0x0b && b == 0)) {
            return parse_unit_reply(std::array{command[0], std::uint8_t{0xb4}, a, b});
        }
    }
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

std::optional<Setting> parse_front_exchange(std::span<const std::uint8_t> request,
                                            std::span<const std::uint8_t> parameters) {
    // No transport header. Require both selectors to match before accepting a map row.
    if (request.size() == 6 && parameters.size() == 4 && request[0] == 0x32 &&
        (request[1] == 0xac || request[1] == 0xec) && request[4] == 0 && request[5] == 0 &&
        request[2] == parameters[0] && request[3] == parameters[1]) {
        return parse_unit_reply(std::array{request[0], request[1], parameters[0], parameters[1],
                                           parameters[2], parameters[3]});
    }
    if (request.size() != 3 || request[0] != 0x0a || request[2] != 0) {
        return std::nullopt;
    }
    if (request[1] == 0x9c && parameters.size() == 1) {
        return parse_unit_reply(std::array{request[0], request[1], parameters[0]});
    }
    if ((request[1] == 0x14 || request[1] == 0xb4) && parameters.size() == 2) {
        return parse_unit_reply(std::array{request[0], request[1], parameters[0], parameters[1]});
    }
    return std::nullopt;
}

std::span<const RearQuery> rear_queries() {
    static constexpr std::uint8_t interval[]{0, 0x13, 0x0b, 0x54, 0};
    static constexpr std::uint8_t limits[]{0, 0x13, 0x0b, 0x64, 0};
    static constexpr std::uint8_t mask[]{0, 0x13, 0x0b, 0x6c, 0};
    static constexpr std::uint8_t sprockets[]{0, 0x13, 0x0b, 0xb4, 0};
    static constexpr std::uint8_t offset[]{0, 0x13, 0x0b, 0x14, 0};
    static constexpr std::uint8_t wireless[]{0, 0x13, 0x40, 0x54, 0xff};
    static constexpr std::uint8_t small[]{0, 0x13, 0x0b, 0x7c, 1, 2, 0, 0};
    static constexpr std::uint8_t large[]{0, 0x13, 0x0b, 0x7c, 2, 2, 0, 0};
    static constexpr RearQuery queries[] = {
        {"Interval", interval},          {"Multi-shift limits", limits},
        {"Multi-shift mask", mask},      {"Cassette", sprockets},
        {"Rear adjustment", offset},     {"Wireless", wireless},
        {"Gear control front 1", small}, {"Gear control front 2", large},
    };
    return queries;
}

std::optional<Setting> parse_rear_response(std::span<const std::uint8_t> request,
                                           std::span<const std::uint8_t> response) {
    const auto queries = rear_queries();
    const auto query = std::ranges::find_if(queries, [request](const auto& entry) {
        return std::ranges::equal(entry.request, request);
    });
    if (query == queries.end() || response.size() != 10 || response[0] != 0x33 ||
        response[1] != request[2] || response[2] != request[3] + 2) {
        return std::nullopt;
    }
    // Discard padding. A reply is meaningful only for its outstanding read.
    const std::array sample{request[2],  request[3],  response[3],
                            response[4], response[5], response[6]};
    const bool pair = request[3] == 0x64 || request[3] == 0x14 || request[3] == 0xb4;
    auto field = parse_unit_reply(std::span(sample).first(request[3] == 0x7c ? 6 : pair ? 4 : 3));
    if (!field || field->name != query->name) {
        return std::nullopt;
    }
    return field;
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
    if (tag == 0x0a9c || (tag == 0x0b64 && b == 0xff)) {
        return std::nullopt;
    }
    return unit_value(tag, a, b);
}

} // namespace di2
