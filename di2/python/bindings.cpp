#include <cstdint>
#include <di2/session.h>
#include <di2/settings.hpp>
#include <di2/telemetry.hpp>
#include <pybind11/pybind11.h>
#include <string_view>

namespace py = pybind11;

PYBIND11_MODULE(_native, module) {
    module.def("service", &di2_service);
    module.def("characteristic", &di2_characteristic);
    module.def("advertisement", &di2_advertisement_service);
    module.def("parse_setting", [](const py::bytes& payload) -> py::object {
        const std::string_view bytes = payload;
        const auto setting =
            di2::parse_setting({reinterpret_cast<const std::uint8_t*>(bytes.data()), bytes.size()});
        if (!setting) {
            return py::none();
        }
        return py::make_tuple(setting->name, setting->value);
    });
    module.def("shifter_slots", [](const py::bytes& payload) -> py::object {
        const std::string_view bytes = payload;
        const auto cells = di2::parse_shifter_cells(
            {reinterpret_cast<const std::uint8_t*>(bytes.data()), bytes.size()});
        if (!cells || !cells->left || !cells->right) {
            return py::none();
        }
        return py::make_tuple(cells->left->slot, cells->right->slot);
    });
    py::class_<di2::PaddleReader>(module, "PaddleReader")
        .def(py::init<>())
        .def("receive", [](di2::PaddleReader& reader, const py::bytes& payload) -> py::object {
            const std::string_view bytes = payload;
            const auto result =
                reader.receive({reinterpret_cast<const std::uint8_t*>(bytes.data()), bytes.size()});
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
        const std::string_view bytes = payload;
        const auto report = di2::parse_switch_report(
            {reinterpret_cast<const std::uint8_t*>(bytes.data()), bytes.size()});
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
                 const std::string_view bytes = payload;
                 // Keep the length check in the shared parser, even for oversized Python inputs.
                 const auto size = bytes.size() > DI2_MAX_VALUE_SIZE
                                       ? DI2_MAX_VALUE_SIZE + 1U
                                       : static_cast<unsigned int>(bytes.size());
                 const auto apply_event = initial ? di2_apply_initial : di2_apply;
                 apply_event(&state, event, reinterpret_cast<const std::uint8_t*>(bytes.data()),
                             size);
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
