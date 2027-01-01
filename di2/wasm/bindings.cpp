#include <array>
#include <cstdint>
#include <di2/session.h>
#include <emscripten/bind.h>
#include <string>

namespace {
emscripten::val position(int number, int count) {
    if (!number) {
        return emscripten::val::null();
    }
    auto result = emscripten::val::object();
    result.set("number", number);
    result.set("count", count);
    return result;
}

class Session {
  public:
    void simulate(int scenario) {
        di2_simulate(&state, scenario);
    }

    void apply(int event, const emscripten::val& input) {
        std::array<std::uint8_t, DI2_MAX_VALUE_SIZE> bytes{};
        const auto size = input["length"].as<unsigned int>();
        if (size > 0 && size <= bytes.size()) {
            auto view = emscripten::val(emscripten::typed_memory_view(size, bytes.data()));
            view.call<void>("set", input);
        }
        di2_apply(&state, event, bytes.data(), size);
    }

    emscripten::val snapshot() const {
        auto result = emscripten::val::object();
        result.set("phase", state.phase);
        result.set("problem", state.error);
        result.set("simulated", state.simulated != 0);
        result.set("demoProfile", std::string(di2_demo_profile(&state)));
        result.set("battery",
                   state.has_battery ? emscripten::val(state.battery) : emscripten::val::null());
        result.set("rear", position(state.rear, state.rear_count));
        result.set("leftCell", state.left_cell);
        result.set("rightCell", state.right_cell);
        result.set("unverifiedFront", position(state.unverified_front, state.front_count));
        result.set("model", state.model[0] ? emscripten::val(std::string(state.model))
                                           : emscripten::val::null());
        result.set("firmware", state.firmware[0] ? emscripten::val(std::string(state.firmware))
                                                 : emscripten::val::null());
        return result;
    }

  private:
    di2_state state{};
};
} // namespace

EMSCRIPTEN_BINDINGS(ritzel) {
    emscripten::class_<Session>("Session")
        .constructor<>()
        .function("simulate", &Session::simulate)
        .function("apply", &Session::apply)
        .function("snapshot", &Session::snapshot);
    emscripten::function(
        "advertisement", +[]() { return std::string(di2_advertisement_service()); });
    emscripten::function("service", +[](int event) { return std::string(di2_service(event)); });
    emscripten::function(
        "characteristic", +[](int event) { return std::string(di2_characteristic(event)); });
}
