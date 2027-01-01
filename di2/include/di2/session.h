#pragma once

// A small C interface for platform bindings. One zero-initialized value per connection attempt.
// Serialize callbacks and discard callbacks from earlier attempts in the platform adapter.
#ifdef __cplusplus
extern "C" {
#endif

enum di2_event {
    DI2_CONNECT = 1,
    DI2_READY = 2,
    DI2_DISCONNECT = 3,
    DI2_UNSUPPORTED = 4,
    DI2_FAILED = 5,
    DI2_BATTERY = 6,
    DI2_GEARS = 7,
    DI2_MODEL = 8,
    DI2_FIRMWARE = 9,
};

enum di2_phase {
    DI2_IDLE = 0,
    DI2_CONNECTING = 1,
    DI2_CONNECTED = 2,
    DI2_WRONG_DEVICE = 3,
    DI2_CONNECTION_FAILED = 4,
};

enum di2_error {
    DI2_OK = 0,
    DI2_OUT_OF_ORDER = 1,
    DI2_INVALID_LENGTH = 2,
    DI2_INVALID_VALUE = 3,
};

enum { DI2_MAX_VALUE_SIZE = 64 };

// Zero gear numbers and empty strings mean unknown. Battery 0% is a valid measurement.
typedef struct di2_state {
    int phase;
    int error;
    int has_battery;
    int battery;
    int rear;
    int rear_count;
    int unverified_front;
    int front_count;
    int simulated;
    char model[DI2_MAX_VALUE_SIZE + 1];
    char firmware[DI2_MAX_VALUE_SIZE + 1];
    // Road shifter cells, 0 unknown, 1 low, 2 medium, 3 high.
    int left_cell;
    int right_cell;
    int has_cell_report;
    // Provisional labels from the latest 2×12 gear report. Empty when unavailable.
    char shift_mode[8];
    char chainrings[12];
    char cassette[12];
} di2_state;

// The input is borrowed for this call only. A bad packet preserves earlier valid readings.
void di2_apply(di2_state* state, int event, const unsigned char* data, unsigned int size);

// Use for discovery reads that may finish after a notification for the same reading.
void di2_apply_initial(di2_state* state, int event, const unsigned char* data, unsigned int size);

enum di2_scenario {
    DI2_DEMO_RIDE = 1,
    DI2_DEMO_LOW_BATTERY = 2,
    DI2_DEMO_MISSING = 3,
    DI2_DEMO_DISCONNECTED = 4,
    DI2_DEMO_FAILURE = 5,
    DI2_DEMO_WRONG_DEVICE = 6,
    DI2_DEMO_BAD_PACKET = 7,
};

// Replaces the state. Only a fresh connect or disconnect leaves simulation.
void di2_simulate(di2_state* state, int scenario);

// Static UTF-8 JSON for a populated demo only. Empty for live or incomplete sessions.
// The example values are for display and must never be treated as a backup.
const char* di2_demo_profile(const di2_state* state);

// Service used to filter advertisements only. Do not open the setup service.
const char* di2_advertisement_service(void);

// Full GATT UUIDs for the four reading events. Empty for other events.
const char* di2_service(int event);
const char* di2_characteristic(int event);

#ifdef __cplusplus
}
#endif
