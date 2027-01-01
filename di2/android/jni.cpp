#include <array>
#include <cstddef>
#include <cstdint>
#include <di2/session.h>
#include <jni.h>
#include <span>
#include <type_traits>

// Java owns the session bytes, so no native handle or finalizer is needed.
static_assert(std::is_trivially_copyable_v<di2_state>);

extern "C" JNIEXPORT jint JNICALL Java_at_stefl_ritzel_di2_Native_size(JNIEnv*, jobject) {
    return sizeof(di2_state);
}

extern "C" JNIEXPORT jstring JNICALL Java_at_stefl_ritzel_di2_Native_uuid(JNIEnv* env, jobject,
                                                                          jint event,
                                                                          jboolean service) {
    return env->NewStringUTF(service ? di2_service(event) : di2_characteristic(event));
}

extern "C" JNIEXPORT jobject JNICALL Java_at_stefl_ritzel_di2_Native_step(JNIEnv* env, jobject,
                                                                          jbyteArray storage,
                                                                          jint event,
                                                                          jbyteArray value) {
    di2_state state{};
    env->GetByteArrayRegion(storage, 0, sizeof(state), reinterpret_cast<jbyte*>(&state));
    if (env->ExceptionCheck()) {
        return nullptr;
    }
    if (event < 0 && event >= -DI2_DEMO_BAD_PACKET) {
        di2_simulate(&state, -event);
    } else {
        const auto size = value ? env->GetArrayLength(value) : 0;
        std::array<std::uint8_t, DI2_MAX_VALUE_SIZE> bytes{};
        if (size > 0 && size <= static_cast<jsize>(bytes.size())) {
            env->GetByteArrayRegion(value, 0, size, reinterpret_cast<jbyte*>(bytes.data()));
            if (env->ExceptionCheck()) {
                return nullptr;
            }
        }
        di2_apply(&state, event, bytes.data(), static_cast<unsigned int>(size));
    }
    env->SetByteArrayRegion(storage, 0, sizeof(state), reinterpret_cast<const jbyte*>(&state));
    if (env->ExceptionCheck()) {
        return nullptr;
    }
    const auto type = env->FindClass("at/stefl/ritzel/di2/Raw");
    if (!type) {
        return nullptr;
    }
    const auto constructor =
        env->GetMethodID(type, "<init>",
                         "(IIZIIIIIIILjava/lang/String;Ljava/lang/String;Ljava/lang/String;"
                         "Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;)V");
    if (!constructor) {
        return nullptr;
    }
    // Session storage is mutable on the JVM. Bound each string before passing it to JNI.
    for (std::span<char> field : std::array<std::span<char>, 5>{
             state.model, state.firmware, state.shift_mode, state.chainrings, state.cassette}) {
        field.back() = '\0';
    }
    const std::array<const char*, 6> labels{
        state.model,      state.firmware,   di2_demo_profile(&state),
        state.shift_mode, state.chainrings, state.cassette};
    std::array<jstring, labels.size()> strings{};
    for (std::size_t i = 0; i < labels.size(); ++i) {
        strings[i] = env->NewStringUTF(labels[i]);
        if (!strings[i]) {
            return nullptr;
        }
    }
    const auto& [model, firmware, demo, mode, rings, cassette] = strings;
    return env->NewObject(type, constructor, state.phase, state.error, state.simulated != 0,
                          state.has_battery ? state.battery : -1, state.rear, state.rear_count,
                          state.unverified_front, state.front_count, state.left_cell,
                          state.right_cell, model, firmware, demo, mode, rings, cassette);
}
