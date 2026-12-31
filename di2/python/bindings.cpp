#include <cstdint>
#include <di2/session.h>
#include <pybind11/pybind11.h>
#include <string_view>

namespace py = pybind11;

PYBIND11_MODULE(_native, module) {
    module.def("service", &di2_service);
    module.def("characteristic", &di2_characteristic);
    module.def("advertisement", &di2_advertisement_service);
    py::class_<di2_state>(module, "State")
        .def(py::init([] { return di2_state{}; }))
        .def("apply",
             [](di2_state& state, int event, const py::bytes& payload) {
                 const std::string_view bytes = payload;
                 // Keep the length check in the shared parser, even for oversized Python inputs.
                 const auto size = bytes.size() > DI2_MAX_VALUE_SIZE
                                       ? DI2_MAX_VALUE_SIZE + 1U
                                       : static_cast<unsigned int>(bytes.size());
                 di2_apply(&state, event, reinterpret_cast<const std::uint8_t*>(bytes.data()),
                           size);
             })
        .def("simulate", &di2_simulate)
        .def_readonly("phase", &di2_state::phase)
        .def_readonly("error", &di2_state::error)
        .def_readonly("simulated", &di2_state::simulated)
        .def_readonly("has_battery", &di2_state::has_battery)
        .def_readonly("battery", &di2_state::battery)
        .def_readonly("rear", &di2_state::rear)
        .def_readonly("rear_count", &di2_state::rear_count)
        .def_readonly("front", &di2_state::unverified_front)
        .def_readonly("front_count", &di2_state::front_count)
        .def_property_readonly("model", [](const di2_state& state) { return state.model; })
        .def_property_readonly("firmware", [](const di2_state& state) { return state.firmware; })
        .def_property_readonly("profile", &di2_demo_profile);
}
