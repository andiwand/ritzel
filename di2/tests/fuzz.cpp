#include <cstddef>
#include <cstdint>
#include <cstdlib>
#include <di2/session.h>
#include <di2/switch_trial.hpp>
#include <di2/telemetry.hpp>
#include <initializer_list>

extern "C" int LLVMFuzzerTestOneInput(const std::uint8_t* data, std::size_t size) {
    auto trial = di2::SwitchTrial::start(1, 2, 3, di2::FrontAction::next).value();
    trial.observe(trial.expected_request());
    if (size >= 20) {
        trial.observe({data, 10});
        trial.observe({data + 10, 10});
        trial.observe({data + 20, size - 20});
        if (trial.result() == di2::TrialResult::response_matches && size != 30) {
            std::abort();
        }
    }

    if (const auto report = di2::parse_switch_report({data, size})) {
        for (std::size_t i = 0; i < report->switches.size(); ++i) {
            const auto& sample = report->switches[i];
            const int raw = sample ? (sample->state_code << 5) | sample->function_code : 0xff;
            if (raw != data[4 + i]) {
                std::abort();
            }
        }
    }

    di2_state state{};
    di2_apply(&state, DI2_CONNECT, nullptr, 0);
    di2_apply(&state, DI2_READY, nullptr, 0);
    for (const int event : {DI2_GEARS, DI2_BATTERY, DI2_MODEL, DI2_FIRMWARE}) {
        di2_apply(&state, event, data, static_cast<unsigned int>(size));
        if (state.battery > 100 || state.rear > state.rear_count || state.rear_count > 14 ||
            state.unverified_front > state.front_count || state.front_count > 3 ||
            state.model[DI2_MAX_VALUE_SIZE] != 0 || state.firmware[DI2_MAX_VALUE_SIZE] != 0) {
            std::abort();
        }
    }
    return 0;
}
