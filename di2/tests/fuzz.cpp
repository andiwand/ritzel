#include <array>
#include <cstddef>
#include <cstdint>
#include <cstdlib>
#include <di2/session.h>
#include <di2/settings.hpp>
#include <di2/switch_trial.hpp>
#include <di2/telemetry.hpp>
#include <initializer_list>
#include <span>

extern "C" int LLVMFuzzerTestOneInput(const std::uint8_t* data, std::size_t size) {
    if (di2::parse_setting({data, size}) && size != 10) {
        std::abort();
    }

    if (di2::parse_unit_reply({data, size}) && size != 3 && size != 4 && size != 6) {
        std::abort();
    }

    if (di2::parse_unit_write({data, size}) && size != 3 && size != 4 && size != 6) {
        std::abort();
    }

    if (size >= 3) {
        const std::span<const std::uint8_t> bytes(data, size);
        const std::size_t split = size >= 7 ? 6 : 3;
        if (di2::parse_front_exchange(bytes.first(split), bytes.subspan(split)) && size != 4 &&
            size != 5 && size != 10) {
            std::abort();
        }
    }
    for (const auto& query : di2::rear_queries()) {
        if (di2::parse_rear_response(query.request, {data, size}) && size != 10) {
            std::abort();
        }
    }
    if (size >= 5) {
        const di2::LeverReading before{data[0], data[1], data[2]};
        const di2::LeverReading after{data[0], data[3], data[4]};
        if (const auto plan = di2::SwitchTrial::plan(before, after)) {
            const auto request = plan->expected_request();
            if ((before.live_x == after.live_x) == (before.live_y == after.live_y) ||
                request[4] != before.slot || request[8] != 0xff ||
                !di2::SwitchTrial::plan(after, before)) {
                std::abort();
            }
        }
    }

    if (size >= 30) {
        const std::array<std::span<const std::uint8_t>, 4> frames{
            {{data, 10}, {data + 10, 10}, {data + 20, 10}, {data + 30, size - 30}}};
        const auto read = di2::read_lever(data[4], frames);
        if (read && (size != 40 || read->slot != data[4] || read->live_x != (data[14] & 31) ||
                     read->live_y != (data[15] & 31))) {
            std::abort();
        }
    }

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
