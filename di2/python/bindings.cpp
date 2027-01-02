#include <array>
#include <cstddef>
#include <cstdint>
#include <di2/session.h>
#include <di2/settings.hpp>
#include <di2/switch_trial.hpp>
#include <di2/telemetry.hpp>
#include <optional>
#include <pybind11/pybind11.h>
#include <span>
#include <string_view>

namespace py = pybind11;

namespace {
// The view borrows from the Python object, which must outlive it.
std::span<const std::uint8_t> view(const py::bytes& payload) {
    const std::string_view text = payload;
    return {reinterpret_cast<const std::uint8_t*>(text.data()), text.size()};
}

py::bytes to_bytes(std::span<const std::uint8_t> data) {
    return {reinterpret_cast<const char*>(data.data()), data.size()};
}
} // namespace

PYBIND11_MODULE(_native, module) {
    module.def("service", &di2_service);
    module.def("characteristic", &di2_characteristic);
    module.def("advertisement", &di2_advertisement_service);
    py::class_<di2::SwitchTrial>(module, "SwitchTrial")
        .def(py::init([](std::uint8_t slot, std::uint8_t x, std::uint8_t y, std::uint8_t new_x,
                         std::uint8_t new_y) {
            auto trial = di2::SwitchTrial::plan({slot, x, y}, {slot, new_x, new_y});
            if (!trial) {
                throw py::value_error("Expected one supported paddle change");
            }
            return *trial;
        }))
        .def("request",
             [](const di2::SwitchTrial& trial) { return to_bytes(trial.expected_request()); })
        .def("observe", [](di2::SwitchTrial& trial, const py::bytes& payload) {
            trial.observe(view(payload));
            if (trial.result() == di2::TrialResult::conflict) {
                throw py::value_error("Unexpected switch event");
            }
            return trial.result() == di2::TrialResult::response_matches;
        });
    module.def("lever_request", [](std::uint8_t slot) {
        const auto request = di2::lever_request(slot);
        if (!request) {
            throw py::value_error("Unknown pairing position");
        }
        return to_bytes(*request);
    });
    module.def("read_lever", [](std::uint8_t slot, py::tuple frames) -> py::object {
        std::array<std::span<const std::uint8_t>, 4> events{};
        if (frames.size() != events.size()) {
            return py::none();
        }
        for (std::size_t i = 0; i < events.size(); ++i) {
            if (!py::isinstance<py::bytes>(frames[i])) {
                return py::none();
            }
            events[i] = view(frames[i].cast<py::bytes>());
        }
        const auto read = di2::read_lever(slot, events);
        if (!read) {
            return py::none();
        }
        return py::make_tuple(read->live_x, read->live_y);
    });
    const auto setting_value = [](const std::optional<di2::Setting>& setting) -> py::object {
        if (!setting) {
            return py::none();
        }
        return py::make_tuple(setting->name, setting->value);
    };
    const auto bind_setting = [&](const char* name, auto parse) {
        module.def(name, [parse, setting_value](const py::bytes& payload) {
            return setting_value(parse(view(payload)));
        });
    };
    bind_setting("parse_setting", di2::parse_setting);
    bind_setting("parse_unit_reply", di2::parse_unit_reply);
    bind_setting("parse_unit_write", di2::parse_unit_write);
    module.def("parse_front_exchange",
               [setting_value](const py::bytes& request, const py::bytes& parameters) {
                   return setting_value(di2::parse_front_exchange(view(request), view(parameters)));
               });
    module.def("rear_queries", [] {
        py::list result;
        for (const auto& query : di2::rear_queries()) {
            result.append(py::make_tuple(query.name, to_bytes(query.request)));
        }
        return py::tuple(result);
    });
    module.def("parse_rear_response",
               [setting_value](const py::bytes& request, const py::bytes& response) {
                   return setting_value(di2::parse_rear_response(view(request), view(response)));
               });
    module.def("shifter_slots", [](const py::bytes& payload) -> py::object {
        const auto cells = di2::parse_shifter_cells(view(payload));
        if (!cells || !cells->left || !cells->right) {
            return py::none();
        }
        return py::make_tuple(cells->left->slot, cells->right->slot);
    });
    py::class_<di2::PaddleReader>(module, "PaddleReader")
        .def(py::init<>())
        .def("receive", [](di2::PaddleReader& reader, const py::bytes& payload) -> py::object {
            const auto result = reader.receive(view(payload));
            if (!result) {
                throw py::value_error("Conflicting paddle reports");
            }
            if (!*result) {
                return py::none();
            }
            const auto& tap = **result;
            return py::make_tuple(tap.slot, tap.x, tap.y);
        });
    module.def("switch_report", [](const py::bytes& payload) -> py::object {
        const auto report = di2::parse_switch_report(view(payload));
        if (!report) {
            return py::none();
        }
        py::tuple samples(report->switches.size());
        for (std::size_t i = 0; i < report->switches.size(); ++i) {
            const auto& sample = report->switches[i];
            if (sample) {
                samples[i] = py::make_tuple(sample->function_code, sample->state_code);
            } else {
                samples[i] = py::none();
            }
        }
        return py::make_tuple(report->slot, samples);
    });
    py::class_<di2_state>(module, "State")
        .def(py::init([] { return di2_state{}; }))
        .def("apply",
             [](di2_state& state, int event, const py::bytes& payload, bool initial) {
                 const auto bytes = view(payload);
                 // Keep the length check in the shared parser, even for oversized Python inputs.
                 const auto size = bytes.size() > DI2_MAX_VALUE_SIZE
                                       ? DI2_MAX_VALUE_SIZE + 1U
                                       : static_cast<unsigned int>(bytes.size());
                 const auto apply_event = initial ? di2_apply_initial : di2_apply;
                 apply_event(&state, event, bytes.data(), size);
             })
        .def("simulate", &di2_simulate)
        .def_readonly("phase", &di2_state::phase)
        .def_readonly("error", &di2_state::error)
        .def_readonly("simulated", &di2_state::simulated)
        .def_readonly("has_battery", &di2_state::has_battery)
        .def_readonly("battery", &di2_state::battery)
        .def_readonly("left_cell", &di2_state::left_cell)
        .def_readonly("right_cell", &di2_state::right_cell)
        .def_readonly("rear", &di2_state::rear)
        .def_readonly("rear_count", &di2_state::rear_count)
        .def_readonly("front", &di2_state::unverified_front)
        .def_readonly("front_count", &di2_state::front_count)
        .def_property_readonly("shift_mode",
                               [](const di2_state& state) { return state.shift_mode; })
        .def_property_readonly("chainrings",
                               [](const di2_state& state) { return state.chainrings; })
        .def_property_readonly("cassette", [](const di2_state& state) { return state.cassette; })
        .def_property_readonly("model", [](const di2_state& state) { return state.model; })
        .def_property_readonly("firmware", [](const di2_state& state) { return state.firmware; })
        .def_property_readonly("profile", &di2_demo_profile);
}
