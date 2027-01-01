#include <di2/session.h>
#include <di2/settings.hpp>
#include <di2/telemetry.hpp>

#include <algorithm>
#include <array>
#include <cstdint>
#include <iterator>
#include <span>
#include <string_view>

namespace {

struct Reading {
    di2_event event;
    const char* service;
    const char* characteristic;
};

constexpr Reading readings[] = {
    {DI2_GEARS, "000018ef-5348-494d-414e-4f5f424c4500", "00002ac1-5348-494d-414e-4f5f424c4500"},
    {DI2_BATTERY, "0000180f-0000-1000-8000-00805f9b34fb", "00002a19-0000-1000-8000-00805f9b34fb"},
    {DI2_MODEL, "0000180a-0000-1000-8000-00805f9b34fb", "00002a24-0000-1000-8000-00805f9b34fb"},
    {DI2_FIRMWARE, "0000180a-0000-1000-8000-00805f9b34fb", "00002a26-0000-1000-8000-00805f9b34fb"},
};

const Reading* find(int event) {
    const auto* const reading = std::ranges::find(readings, event, &Reading::event);
    return reading == std::end(readings) ? nullptr : reading;
}

int error(di2::ParseError reason) {
    return reason == di2::ParseError::invalid_length ? DI2_INVALID_LENGTH : DI2_INVALID_VALUE;
}

// Accept only short printable identifiers. Never request the serial-number characteristic.
int identifier(std::span<const std::uint8_t> bytes, std::span<char> output) {
    if (bytes.empty() || bytes.size() >= output.size()) {
        return DI2_INVALID_LENGTH;
    }
    for (const auto byte : bytes) {
        if (byte < 32 || byte > 126) {
            return DI2_INVALID_VALUE;
        }
    }
    std::ranges::fill(output, '\0');
    std::ranges::copy(bytes, output.begin());
    return DI2_OK;
}

void label(std::span<char> output, std::string_view text) {
    if (text.size() >= output.size()) {
        text = {};
    }
    std::ranges::copy(text, output.begin());
    output[text.size()] = '\0';
}

void update(di2_state& state, int event, std::span<const std::uint8_t> bytes) {
    if (event == DI2_CONNECT || event == DI2_DISCONNECT) {
        state = {};
        state.phase = event == DI2_CONNECT ? DI2_CONNECTING : DI2_IDLE;
        return;
    }
    if (state.simulated || (state.phase != DI2_CONNECTING && state.phase != DI2_CONNECTED)) {
        state.error = DI2_OUT_OF_ORDER;
        return;
    }
    if (event == DI2_FAILED || event == DI2_UNSUPPORTED) {
        state = {};
        state.phase = event == DI2_FAILED ? DI2_CONNECTION_FAILED : DI2_WRONG_DEVICE;
        return;
    }
    // Short reports share the gear characteristic. Keep the last gear and any warning.
    if (state.phase == DI2_CONNECTED && event == DI2_GEARS &&
        (bytes.size() == 3 || bytes.size() == 6)) {
        if (const auto cells = di2::parse_shifter_cells(bytes)) {
            state.has_cell_report = 1;
            state.left_cell = cells->left ? cells->left->level : 0;
            state.right_cell = cells->right ? cells->right->level : 0;
        }
        return;
    }
    state.error = DI2_OK;
    if (state.phase == DI2_CONNECTING) {
        if (event == DI2_READY) {
            state.phase = DI2_CONNECTED;
        } else {
            state.error = DI2_OUT_OF_ORDER;
        }
        return;
    }

    switch (event) {
    case DI2_BATTERY:
        if (const auto battery = di2::parse_battery(bytes)) {
            state.battery = *battery;
            state.has_battery = 1;
        } else {
            state.error = error(battery.error());
        }
        break;
    case DI2_GEARS:
        if (const auto gears = di2::parse_gears(bytes)) {
            state.rear = gears->rear.number;
            state.rear_count = gears->rear.count;
            const auto front = gears->unverified_front.value_or(di2::GearPosition{});
            state.unverified_front = front.number;
            state.front_count = front.count;
            const bool road = front.count == 2 && state.rear_count == 12;
            label(state.shift_mode, road ? di2::shift_mode(bytes[1]) : "");
            label(state.chainrings, road ? di2::chainrings(bytes[13], bytes[14]) : "");
            label(state.cassette, road ? di2::cassette(bytes[15], bytes[16]) : "");
        } else {
            state.error = error(gears.error());
        }
        break;
    case DI2_MODEL:
        state.error = identifier(bytes, state.model);
        break;
    case DI2_FIRMWARE:
        state.error = identifier(bytes, state.firmware);
        break;
    default:
        state.error = DI2_OUT_OF_ORDER;
    }
}

} // namespace

const char* di2_advertisement_service() {
    return "000018ff-5348-494d-414e-4f5f424c4500";
}

const char* di2_service(int event) {
    const auto* const reading = find(event);
    return reading ? reading->service : "";
}

const char* di2_characteristic(int event) {
    const auto* const reading = find(event);
    return reading ? reading->characteristic : "";
}

void di2_apply(di2_state* state, int event, const unsigned char* data, unsigned int size) {
    if (!state) {
        return;
    }
    if ((!data && size != 0) || size > DI2_MAX_VALUE_SIZE || (event < DI2_BATTERY && size != 0)) {
        state->error = DI2_INVALID_LENGTH;
        return;
    }
    update(*state, event, {data, size});
}

void di2_apply_initial(di2_state* state, int event, const unsigned char* data, unsigned int size) {
    if (state && state->phase == DI2_CONNECTED && !state->simulated) {
        // 2AC1 carries both gear positions and shifter battery levels.
        if (event == DI2_GEARS && (size == 6 ? state->has_cell_report : state->rear)) {
            return;
        }
        if ((event == DI2_BATTERY && state->has_battery) ||
            (event == DI2_MODEL && state->model[0]) ||
            (event == DI2_FIRMWARE && state->firmware[0])) {
            return;
        }
    }
    di2_apply(state, event, data, size);
}

void di2_simulate(di2_state* state, int scenario) {
    if (!state) {
        return;
    }
    update(*state, DI2_CONNECT, {});
    if (scenario < DI2_DEMO_RIDE || scenario > DI2_DEMO_BAD_PACKET) {
        *state = {};
        state->error = DI2_INVALID_VALUE;
    } else if (scenario == DI2_DEMO_DISCONNECTED) {
        update(*state, DI2_DISCONNECT, {});
    } else if (scenario == DI2_DEMO_FAILURE || scenario == DI2_DEMO_WRONG_DEVICE) {
        update(*state, scenario == DI2_DEMO_FAILURE ? DI2_FAILED : DI2_UNSUPPORTED, {});
    } else {
        update(*state, DI2_READY, {});
    }
    if (state->phase == DI2_CONNECTED && scenario != DI2_DEMO_MISSING) {
        constexpr std::uint8_t model[] = {'R', 'D', '-', 'R', '7', '1', '5', '0'};
        constexpr std::uint8_t firmware[] = {'4', '.', '3', '.', '1'};
        constexpr std::array<std::uint8_t, 17> gears{0, 0xff, 0, 1, 2, 7, 12};
        const std::uint8_t battery = scenario == DI2_DEMO_LOW_BATTERY ? 12 : 86;
        update(*state, DI2_MODEL, model);
        update(*state, DI2_FIRMWARE, firmware);
        update(*state, DI2_BATTERY, {&battery, 1});
        update(*state, DI2_GEARS, gears);
        if (scenario == DI2_DEMO_BAD_PACKET) {
            update(*state, DI2_GEARS, {});
        }
    }
    state->simulated = 1;
}

const char* di2_demo_profile(const di2_state* state) {
    if (!state || !state->simulated || state->phase != DI2_CONNECTED || !state->has_battery) {
        return "";
    }
    // The demo combines the earlier rear firmware with later observations and examples.
    return R"json({
        "simulated": true,
        "components": [
            {"role":"rearDerailleur","model":"RD-R7150","firmware":"4.3.1","bluetoothFirmware":"4.1.0.0"},
            {"role":"frontDerailleur","model":"FD-R7150","firmware":"4.2.0"},
            {"role":"leftShifter","model":"ST-R7170-L","firmware":"4.3.0"},
            {"role":"rightShifter","model":"ST-R7170-R","firmware":"4.3.0"},
            {"role":"battery","model":"BT-DN300","firmware":"4.2.0"}
        ],
        "settings": {
            "chainrings":[50,34],
            "modes":{"S1":"semiSynchronized","S2":"synchronized"},
            "multiShift":true,
            "wireless":["ANT","Bluetooth LE"],
            "adjustment":{"front":0,"rear":-2}
        },
        "examples": {
            "activeMode":"manual",
            "shiftSpeed":"normal",
            "shiftLimit":2,
            "buttons":{"leftX":"frontUp","leftY":"frontDown","rightX":"rearDown","rightY":"rearUp"}
        }
    })json";
}
