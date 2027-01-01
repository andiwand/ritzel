#include <array>
#include <cstdint>
#include <cstdlib>
#include <di2/session.h>
#include <iostream>
#include <string_view>

namespace {
void check(bool passed, std::string_view label) {
    if (!passed) {
        std::cerr << label << '\n';
        std::exit(EXIT_FAILURE);
    }
}
} // namespace

int main() {
    di2_state state{};
    check(!*di2_demo_profile(&state), "No demo details before connection");
    check(std::string_view{di2_advertisement_service()} == "000018ff-5348-494d-414e-4f5f424c4500",
          "Advertisement UUID");
    const auto signal = [&](int event) { di2_apply(&state, event, nullptr, 0); };
    const std::uint8_t zero = 0;
    signal(DI2_READY);
    check(state.phase == DI2_IDLE && state.error == DI2_OUT_OF_ORDER, "No unsolicited connection");
    signal(DI2_CONNECT);
    di2_apply(&state, DI2_BATTERY, &zero, 1);
    check(state.phase == DI2_CONNECTING && !state.has_battery && state.error == DI2_OUT_OF_ORDER,
          "Wait for discovery");
    signal(DI2_READY);
    di2_apply(&state, DI2_BATTERY, &zero, 1);
    check(state.has_battery && state.battery == 0 && !state.error, "Empty battery");
    check(!*di2_demo_profile(&state), "No demo details on real data");
    std::array<std::uint8_t, 17> road{0, 5, 255, 2, 2, 7, 12, 0, 0, 0, 0, 248, 8, 6, 0, 18, 0};
    di2_apply(&state, DI2_GEARS, road.data(), road.size());
    check(std::string_view(state.shift_mode) == "S1" &&
              std::string_view(state.chainrings) == "50 - 34T" &&
              std::string_view(state.cassette) == "11 - 34T",
          "2x12 gear labels");
    road[1] = 255;
    road[14] = 1;
    road[15] = 0xff;
    di2_apply(&state, DI2_GEARS, road.data(), road.size());
    check(!*state.shift_mode && !*state.chainrings && !*state.cassette, "Unknown labels clear");
    road[1] = 0;
    road[0] = 7;
    road[5] = 1;
    di2_apply(&state, DI2_GEARS, road.data(), road.size());
    check(!*state.shift_mode && state.rear == 7 && state.error == DI2_INVALID_VALUE,
          "Other record types cannot replace gear readings");
    std::array<std::uint8_t, 17> gears{0, 0, 0, 255, 255, 5, 12};
    di2_apply(&state, DI2_GEARS, gears.data(), gears.size());
    for (const auto length : {3U, 6U}) {
        di2_apply(&state, DI2_GEARS, gears.data(), length);
        check(state.error == DI2_OK && state.rear == 5, "Ignore non-gear notifications");
    }
    // The RD-R7150 also sent a 15-byte report between valid readings.
    const std::array<std::uint8_t, 15> unknown{};
    di2_apply(&state, DI2_GEARS, unknown.data(), unknown.size());
    check(state.error == DI2_INVALID_LENGTH && state.rear == 5, "Keep gear on unknown report");
    di2_apply(&state, DI2_GEARS, gears.data(), gears.size());
    check(state.error == DI2_OK && state.rear == 5, "Resume after unknown report");
    const auto cells = [&](std::array<std::uint8_t, 6> report) {
        di2_apply(&state, DI2_GEARS, report.data(), report.size());
    };
    cells({6, 0x12, 0x11, 0, 0, 15});
    check(state.left_cell == 3 && state.right_cell == 3, "Both shifters high");
    cells({6, 0, 0x21, 0x11, 0x12, 0x90});
    check(state.left_cell == 1 && state.right_cell == 2, "Cells follow the slot order");
    cells({4, 0, 0, 0, 0, 0});
    check(state.left_cell == 1 && state.right_cell == 2, "Unrelated report");
    cells({6, 0x11, 0x11, 0x22, 0, 0xff});
    check(!state.left_cell && !state.right_cell, "Duplicate or missing shifter");
    const std::array<std::uint8_t, 6> initial{6, 0x12, 0x11, 0, 0, 15};
    di2_apply_initial(&state, DI2_GEARS, initial.data(), initial.size());
    check(!state.left_cell && !state.right_cell, "A stale read cannot restore unknown levels");
    gears[5] = 8;
    di2_apply_initial(&state, DI2_GEARS, gears.data(), gears.size());
    check(state.rear == 5, "Gear notification wins over initial read");
    check(state.rear == 5 && state.has_battery && !state.battery, "Independent battery fields");
    const std::uint8_t bad = 255;
    di2_apply(&state, DI2_BATTERY, &bad, 1);
    check(state.error == DI2_INVALID_VALUE && state.has_battery && !state.battery,
          "Keep last reading");
    for (const auto length : {3U, 6U}) {
        di2_apply(&state, DI2_GEARS, gears.data(), length);
        check(state.error == DI2_INVALID_VALUE, "Ignored packets preserve errors");
    }
    std::array<std::uint8_t, DI2_MAX_VALUE_SIZE> model{};
    model.fill('a');
    di2_apply(&state, DI2_MODEL, model.data(), model.size());
    check(std::string_view{state.model}.size() == 64 && state.firmware[0] == 0, "Bounded string");
    model[1] = 0;
    di2_apply(&state, DI2_MODEL, model.data(), model.size());
    check(state.error == DI2_INVALID_VALUE && state.model[1] == 'a', "Reject embedded null");
    di2_apply(&state, DI2_MODEL, nullptr, 1);
    check(state.error == DI2_INVALID_LENGTH, "Bad pointer");
    di2_apply(&state, DI2_MODEL, model.data(), 65);
    check(state.error == DI2_INVALID_LENGTH, "Bad length");
    signal(DI2_DISCONNECT);
    check(!state.has_cell_report, "Do not carry shifter reports into the next connection");
    di2_apply(&state, DI2_BATTERY, &zero, 1);
    check(!state.has_battery && !state.model[0] && state.phase == DI2_IDLE, "Late callback");
    check(std::string_view{di2_characteristic(DI2_GEARS)} == "00002ac1-5348-494d-414e-4f5f424c4500",
          "Gear UUID");
    check(!*di2_service(DI2_CONNECT) && !*di2_characteristic(123), "No unknown UUID");
    di2_simulate(&state, DI2_DEMO_RIDE);
    check(std::string_view{di2_demo_profile(&state)}.find("ST-R7170-L") != std::string_view::npos,
          "Demo profile includes shifters");
    check(state.simulated && state.phase == DI2_CONNECTED && state.rear == 7 &&
              state.battery == 86 && state.unverified_front == 1,
          "Simulator");
    di2_apply(&state, DI2_BATTERY, &zero, 1);
    check(state.error == DI2_OUT_OF_ORDER && state.battery == 86, "No real data in demo");
    di2_simulate(&state, DI2_DEMO_LOW_BATTERY);
    check(state.battery == 12, "Low battery");
    di2_simulate(&state, DI2_DEMO_MISSING);
    check(!*di2_demo_profile(&state), "Missing demo readings also hide the component list");
    check(!state.has_battery && !state.rear && state.phase == DI2_CONNECTED, "Missing telemetry");
    di2_simulate(&state, DI2_DEMO_FAILURE);
    check(state.phase == DI2_CONNECTION_FAILED, "Failure");
    di2_simulate(&state, DI2_DEMO_WRONG_DEVICE);
    check(state.phase == DI2_WRONG_DEVICE, "Wrong device");
    di2_simulate(&state, DI2_DEMO_BAD_PACKET);
    check(state.error == DI2_INVALID_LENGTH && state.rear == 7, "Keep last gear");
    di2_simulate(&state, DI2_DEMO_DISCONNECTED);
    check(state.phase == DI2_IDLE && !state.has_battery && !state.rear, "Lost connection");
    signal(DI2_CONNECT);
    check(!*di2_demo_profile(&state), "Demo settings cleared on reconnect");
    check(!state.simulated && !state.error && state.phase == DI2_CONNECTING, "Fresh session");
}
