#include <di2/settings.hpp>

#include <array>
#include <cstddef>
#include <cstdint>
#include <cstdlib>
#include <initializer_list>
#include <iostream>
#include <vector>

namespace {
using Frame = std::array<std::uint8_t, 10>;

void verify(Frame frame, const std::optional<di2::Setting>& expected) {
    if (di2::parse_setting(frame) != expected) {
        std::cerr << "Unexpected result for tag " << std::hex << +frame[1] << ' ' << +frame[2]
                  << '\n';
        std::exit(EXIT_FAILURE);
    }
}

void reply(std::initializer_list<std::uint8_t> bytes, const std::optional<di2::Setting>& expected) {
    if (di2::parse_unit_reply(bytes) != expected) {
        std::cerr << "Unexpected unit reply\n";
        std::exit(EXIT_FAILURE);
    }
}
} // namespace

int main() {
    using di2::Setting;
    const auto write = [](std::initializer_list<std::uint8_t> bytes) {
        return di2::parse_unit_write(bytes);
    };
    const std::array<std::uint8_t, 6> front{0x32, 0xac, 0, 1, 0, 0};
    const std::array<std::uint8_t, 4> semi{0, 1, 0xfe, 2};
    if (di2::parse_front_exchange(front, semi) != Setting{"Semi 1 up", "2"} ||
        di2::parse_front_exchange(front, {}) ||
        write({0x32, 0xa8, 1, 2, 0xfe, 0}) != Setting{"Semi 1 down", "0"} ||
        write({0x32, 0xa8, 1, 2, 0xfe, 5}) || write({0x32, 0xe8, 1, 2, 0xfe, 2}) ||
        write({10, 0x98, 1}) != Setting{"Front shift interval", "Slow"} || write({10, 0x98, 3}) ||
        write({11, 0, 5}) != Setting{"Active shift mode", "S1"} || write({10, 0, 3}) ||
        write({11, 0x10, 255, 18, 0, 0}) != Setting{"Rear adjustment", "-1"} ||
        write({11, 0x10, 19, 18, 0, 0}) || write({11, 0x10, 1, 18, 1, 0})) {
        return EXIT_FAILURE;
    }
    if (write({0x40, 0x50, 2}) != Setting{"Wireless", "Bluetooth LE"} ||
        write({11, 0x50, 4, 0, 0, 0}) != Setting{"Interval", "Fast"} ||
        write({11, 0x60, 2, 255, 0, 0}) != Setting{"Multi-shift limits", "2 / No limit"} ||
        write({11, 0x68, 3, 0, 0, 0}) != Setting{"Multi-shift mask", "3"} ||
        write({11, 0x50, 4, 1, 0, 0}) || write({11, 0x60, 2, 3, 0, 1}) ||
        write({11, 0x54, 4, 0, 0, 0}) || write({11, 0x68, 16, 0, 0, 0}) || write({0x40, 0x50, 4}) ||
        write({11, 0x60, 2, 3})) {
        return EXIT_FAILURE;
    }
    if (write({10, 0xb0, 6, 0}) != Setting{"Chainrings", "50 - 34T"} ||
        write({11, 0xb0, 20, 0}) != Setting{"Cassette", "11 - 36T"} || write({11, 0xb0, 4, 1}) ||
        write({10, 0xb0, 6, 1})) {
        return EXIT_FAILURE;
    }
    reply({0x32, 0xac, 0x10, 1, 7, 5}, Setting{"Synchro 2 up", "7 -> 5"});
    reply({0x32, 0xac, 0x11, 2, 2, 4}, Setting{"Synchro 2 down", "2 -> 4"});
    reply({0x32, 0xec, 0, 1, 7, 5}, Setting{"Secondary 1 up", "7 -> 5"});
    reply({0x32, 0xac, 1, 1, 7, 5}, std::nullopt);
    reply({0x32, 0xac, 2, 1, 7, 5}, std::nullopt);
    reply({0x32, 0xac, 0, 1, 0, 5}, std::nullopt);
    reply({0x32, 0xac, 0, 1, 7, 13}, std::nullopt);
    reply({11, 0x7c, 2, 2, 10, 2}, std::nullopt);
    reply({11, 0x7c, 1, 2, 0xff, 2}, std::nullopt);
    if (write({0x32, 0xa8, 0x10, 1, 7, 5}) != Setting{"Synchro 2 up", "7 -> 5"} ||
        write({0x32, 0xe8, 1, 2, 2, 4}) != Setting{"Secondary 1 down", "2 -> 4"} ||
        write({11, 0x78, 1, 2, 10, 2}) !=
            Setting{"Gear control front 1", "Max 10 / substitute 2"}) {
        return EXIT_FAILURE;
    }
    const auto queries = di2::rear_queries();
    constexpr std::array<Frame, 8> responses{{
        {0x33, 11, 0x56, 3, 0xee},
        {0x33, 11, 0x66, 0xff, 3},
        {0x33, 11, 0x6e, 9},
        {0x33, 11, 0xb6, 2, 1},
        {0x33, 11, 0x16, 0xfe, 18},
        {0x33, 0x40, 0x56, 3},
        {0x33, 11, 0x7e, 1, 2, 10, 2},
        {0x33, 11, 0x7e, 2, 2, 0xff, 0},
    }};
    constexpr std::array expected{"Normal",
                                  "No limit / 3",
                                  "9",
                                  "11 - 34T",
                                  "-2",
                                  "ANT/Bluetooth LE",
                                  "Max 10 / substitute 2",
                                  "Max FF / substitute 0"};
    if (queries.size() != responses.size()) {
        return EXIT_FAILURE;
    }
    for (std::size_t i = 0; i < queries.size(); ++i) {
        const auto& query = queries[i];
        auto response = responses[i];
        if (di2::parse_rear_response(query.request, response) != Setting{query.name, expected[i]} ||
            di2::parse_rear_response({}, response) ||
            di2::parse_rear_response(query.request, std::span(response).first(9))) {
            return EXIT_FAILURE;
        }
        for (auto& byte : std::span(response).first<3>()) {
            byte ^= 1;
            if (di2::parse_rear_response(query.request, response)) {
                return EXIT_FAILURE;
            }
            byte ^= 1;
        }
        for (std::size_t j = 0; j < query.request.size(); ++j) {
            std::vector bad(query.request.begin(), query.request.end());
            bad[j] ^= 1;
            if (di2::parse_rear_response(bad, response)) {
                return EXIT_FAILURE;
            }
        }
    }

    reply({0x0a, 0xb4, 6, 0}, Setting{"Chainrings", "50 - 34T"});
    reply({0x0b, 0xb4, 2, 1}, Setting{"Cassette", "11 - 34T"});
    reply({0x0b, 0xb4, 4, 1}, Setting{"Cassette", "11 - 36T"});
    reply({0x0b, 0xb4, 18, 0}, Setting{"Cassette", "11 - 34T"});
    reply({0x0b, 0xb4, 18, 1}, std::nullopt);
    reply({0x0b, 0xb4, 2, 17}, std::nullopt);
    reply({0x0b, 0xb0, 2, 1}, std::nullopt);
    reply({0x0b, 0x54, 3}, Setting{"Interval", "Normal"});
    reply({0x0b, 0x6c, 7}, Setting{"Multi-shift mask", "7"});
    reply({0x0b, 0x64, 0xff, 2}, Setting{"Multi-shift limits", "No limit / 2"});
    reply({0x0b, 0x64, 3, 0xff}, Setting{"Multi-shift limits", "3 / No limit"});
    reply({0x0a, 0x14, 0xff, 18}, Setting{"Front adjustment", "-1"});
    reply({0x0b, 0x14, 0xff, 18}, Setting{"Rear adjustment", "-1"});
    reply({0x40, 0x54, 3}, Setting{"Wireless", "ANT/Bluetooth LE"});
    reply({0x0b, 0x64, 0xff}, std::nullopt);
    reply({0x0b, 0x64, 1, 2}, std::nullopt);
    reply({0x0b, 0x54, 1, 0}, std::nullopt);
    reply({0x0b, 0x14, 0xff, 0xff}, std::nullopt);
    reply({0x40, 0x50, 3}, std::nullopt);
    reply({0x0b, 0x54}, std::nullopt);
    reply({0, 0x0b, 0x64, 2, 3}, std::nullopt);

    verify({0, 0x0b, 0, 0, 0xff}, Setting{"Active shift mode", "Manual"});
    verify({0, 0x0b, 0, 5}, Setting{"Active shift mode", "S1"});
    verify({0, 0x0b, 0, 6}, Setting{"Active shift mode", "S2"});
    verify({0, 0x0a, 8, 2}, Setting{"Front position", "2"});
    verify({0, 0x0b, 8, 12}, Setting{"Rear position", "12"});
    verify({0, 0x0a, 0x18, 1, 2}, Setting{"Front positions", "1 to 2"});
    verify({0, 0x0b, 0x18, 1, 12}, Setting{"Rear positions", "1 to 12"});
    verify({0, 0x0a, 0x14, 0, 18}, Setting{"Front adjustment", "0"});
    verify({0, 0x0b, 0x14, 0xfe, 18}, Setting{"Rear adjustment", "-2"});
    verify({0, 0x0b, 0x14, 0xff, 18}, std::nullopt);
    verify({0, 0x0b, 0x14, 19, 18}, std::nullopt);
    verify({0, 0x0a, 0x14, 0xed, 18}, std::nullopt);
    verify({0, 0x0a, 0x14, 0, 17}, std::nullopt);
    verify({0, 0x0b, 0x54, 1}, Setting{"Interval", "Very slow"});
    verify({0, 0x0b, 0x54, 3}, Setting{"Interval", "Normal"});
    verify({0, 0x0b, 0x54, 5}, Setting{"Interval", "Very fast"});
    verify({0, 0x0b, 0x54, 0}, std::nullopt);
    verify({0, 0x0b, 0x54, 6}, std::nullopt);
    verify({0, 0x0b, 0x64, 3, 2}, Setting{"Multi-shift limits", "3 / 2"});
    verify({0, 0x0b, 0x64, 3, 0xff}, std::nullopt);
    verify({0, 0x0b, 0x64, 0xff, 2}, std::nullopt);
    verify({0, 0x0b, 0x6c, 15}, Setting{"Multi-shift mask", "15"});
    verify({0, 0x0b, 0x6c, 16}, std::nullopt);
    verify({0, 0x0b, 0x20, 0xee, 18}, Setting{"Rear adjustment range", "-18 to 18"});
    verify({0, 0x0a, 0xb0, 6, 0, 2, 3, 4, 5, 6}, Setting{"Chainrings", "50 - 34T"});
    verify({0, 0x0b, 0xb0, 18}, Setting{"Cassette", "11 - 34T"});
    verify({0, 0x0b, 0xb0, 20}, Setting{"Cassette", "11 - 36T"});
    verify({0, 0x40, 0x54, 0}, Setting{"Wireless", "Off"});
    verify({0, 0x40, 0x54, 1}, Setting{"Wireless", "ANT"});
    verify({0, 0x40, 0x54, 2}, Setting{"Wireless", "Bluetooth LE"});
    verify({0, 0x40, 0x54, 3}, Setting{"Wireless", "ANT/Bluetooth LE"});
    verify({0, 0x40, 0x54, 4}, std::nullopt);
    verify({0, 0x26, 0x10, 80}, Setting{"Battery 26 10", "80"});
    verify({0, 0x26, 0x40, 50}, Setting{"Battery 26 40", "50"});
    verify({0, 0x26, 0x10, 0}, Setting{"Battery 26 10", "0"});
    verify({0, 0x26, 0x40, 100}, Setting{"Battery 26 40", "100"});
    for (const auto& frame :
         {Frame{1, 0x0b, 0, 5}, Frame{0, 0x0b, 0, 4}, Frame{0, 0x0b, 0, 0xff},
          Frame{0, 0x0b, 8, 13}, Frame{0, 0x0a, 8, 0}, Frame{0, 0x0b, 0x18, 1, 11},
          Frame{0, 0x0b, 0x20, 0xff, 18}, Frame{0, 0x0b, 0x20, 4, 3}, Frame{0, 0x0a, 0xb0, 6, 1},
          Frame{0, 0x0b, 0xb0, 0xff, 0xff}, Frame{0, 0x0b, 0xb0, 19}, Frame{0, 0x26, 0x10, 101},
          Frame{0, 1, 0x2e, 0x44}}) {
        verify(frame, std::nullopt);
    }
    const std::array<std::uint8_t, 11> oversized{0, 0x0b, 0, 5};
    for (std::size_t n = 0; n <= oversized.size(); ++n) {
        if (di2::parse_setting(std::span(oversized).first(n)).has_value() != (n == 10)) {
            return EXIT_FAILURE;
        }
    }
}
