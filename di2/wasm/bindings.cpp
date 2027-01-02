#include <array>
#include <cstdint>
#include <di2/session.h>
#include <di2/settings.hpp>
#include <di2/switch_trial.hpp>
#include <emscripten/bind.h>
#include <optional>
#include <span>
#include <string>

namespace {
bool copy_event(const emscripten::val& event, std::span<std::uint8_t> bytes) {
    if (event["length"].as<unsigned int>() != bytes.size()) {
        return false;
    }
    auto view = emscripten::val(emscripten::typed_memory_view(bytes.size(), bytes.data()));
    view.call<void>("set", event);
    return true;
}

emscripten::val setting_object(const std::optional<di2::Setting>& setting) {
    if (!setting) {
        return emscripten::val::null();
    }
    auto result = emscripten::val::object();
    result.set("name", std::string(setting->name));
    result.set("value", setting->value);
    return result;
}

emscripten::val parse_setting(const emscripten::val& frame) {
    std::array<std::uint8_t, 10> bytes{};
    if (!copy_event(frame, bytes)) {
        return emscripten::val::null();
    }
    return setting_object(di2::parse_setting(bytes));
}

template <auto parse> emscripten::val parse_unit(const emscripten::val& reply) {
    std::array<std::uint8_t, 6> bytes{};
    const auto size = reply["length"].as<unsigned int>();
    if (size > bytes.size() || size < 3 || !copy_event(reply, std::span(bytes).first(size))) {
        return emscripten::val::null();
    }
    return setting_object(parse(std::span(bytes).first(size)));
}

emscripten::val parse_front_exchange(const emscripten::val& request,
                                     const emscripten::val& parameters) {
    std::array<std::uint8_t, 6> query{};
    std::array<std::uint8_t, 4> data{};
    const auto n = request["length"].as<unsigned int>();
    const auto m = parameters["length"].as<unsigned int>();
    if ((n != 3 && n != 6) || m == 0 || m > data.size() ||
        !copy_event(request, std::span(query).first(n)) ||
        !copy_event(parameters, std::span(data).first(m))) {
        return emscripten::val::null();
    }
    return setting_object(
        di2::parse_front_exchange(std::span(query).first(n), std::span(data).first(m)));
}

emscripten::val parse_rear_response(const emscripten::val& request,
                                    const emscripten::val& response) {
    std::array<std::uint8_t, 8> query{};
    const auto size = request["length"].as<unsigned int>();
    std::array<std::uint8_t, 10> frame{};
    if ((size != 5 && size != 8) || !copy_event(request, std::span(query).first(size)) ||
        !copy_event(response, frame)) {
        return emscripten::val::null();
    }
    return setting_object(di2::parse_rear_response(std::span(query).first(size), frame));
}

emscripten::val read_lever(std::uint8_t slot, const emscripten::val& events) {
    std::array<std::array<std::uint8_t, 10>, 4> frames{};
    std::array<std::span<const std::uint8_t>, 4> values{};
    if (events["length"].as<unsigned int>() != frames.size()) {
        return emscripten::val::null();
    }
    for (unsigned int i = 0; i < frames.size(); ++i) {
        if (!copy_event(events[i], frames[i])) {
            return emscripten::val::null();
        }
        values[i] = frames[i];
    }
    const auto reading = di2::read_lever(slot, values);
    if (!reading) {
        return emscripten::val::null();
    }
    auto result = emscripten::val::object();
    result.set("slot", reading->slot);
    result.set("liveX", reading->live_x);
    result.set("liveY", reading->live_y);
    result.set("version", std::string("4.3.0"));
    return result;
}

std::string check_events(std::optional<di2::SwitchTrial> trial, const emscripten::val& events) {
    const auto count = events["length"].as<unsigned int>();
    if (!trial || count > 4) {
        return "conflict";
    }
    std::array<std::uint8_t, 11> event{};
    for (unsigned int i = 0; i < count; ++i) {
        auto bytes = std::span(event).first(i == 0 ? 11U : 10U);
        if (!copy_event(events[i], bytes)) {
            return "conflict";
        }
        trial->observe(bytes);
    }
    switch (trial->result()) {
    case di2::TrialResult::response_matches:
        return "responseMatches";
    case di2::TrialResult::incomplete:
        return "incomplete";
    default:
        return "conflict";
    }
}

std::string check_left_x(std::uint8_t slot, std::uint8_t x, std::uint8_t y, bool next,
                         const emscripten::val& events) {
    const auto target = next ? di2::FrontAction::next : di2::FrontAction::up;
    return check_events(di2::SwitchTrial::start(slot, x, y, target), events);
}

std::string check_switch(std::uint8_t slot, std::uint8_t x, std::uint8_t y, std::uint8_t new_x,
                         std::uint8_t new_y, const emscripten::val& events) {
    return check_events(di2::SwitchTrial::plan({slot, x, y}, {slot, new_x, new_y}), events);
}

emscripten::val position(int number, int count) {
    if (!number) {
        return emscripten::val::null();
    }
    auto result = emscripten::val::object();
    result.set("number", number);
    result.set("count", count);
    return result;
}

emscripten::val text(const char* label) {
    return *label ? emscripten::val(std::string(label)) : emscripten::val::null();
}

class Session {
  public:
    void simulate(int scenario) {
        di2_simulate(&state, scenario);
    }

    void apply(int event, const emscripten::val& input, bool initial) {
        std::array<std::uint8_t, DI2_MAX_VALUE_SIZE> bytes{};
        const auto size = input["length"].as<unsigned int>();
        if (size <= bytes.size()) {
            copy_event(input, std::span(bytes).first(size));
        }
        const auto apply_event = initial ? di2_apply_initial : di2_apply;
        apply_event(&state, event, bytes.data(), size);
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
        result.set("model", text(state.model));
        result.set("firmware", text(state.firmware));
        result.set("shiftMode", text(state.shift_mode));
        result.set("chainrings", text(state.chainrings));
        result.set("cassette", text(state.cassette));
        return result;
    }

  private:
    di2_state state{};
};
} // namespace

EMSCRIPTEN_BINDINGS(ritzel) {
    emscripten::function("parseSetting", &parse_setting);
    emscripten::function("parseUnitReply", &parse_unit<di2::parse_unit_reply>);
    emscripten::function("parseUnitWrite", &parse_unit<di2::parse_unit_write>);
    emscripten::function("parseFrontExchange", &parse_front_exchange);
    emscripten::function("parseRearResponse", &parse_rear_response);
    emscripten::function("readLever", &read_lever);
    emscripten::function("checkSwitch", &check_switch);
    emscripten::function("checkLeftX", &check_left_x);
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
