#include <array>
#include <cstdint>
#include <di2/session.h>
#include <jni.h>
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
    const auto constructor = env->GetMethodID(
        type, "<init>", "(IIZIIIIIIILjava/lang/String;Ljava/lang/String;Ljava/lang/String;)V");
    if (!constructor) {
        return nullptr;
    }
    state.model[DI2_MAX_VALUE_SIZE] = state.firmware[DI2_MAX_VALUE_SIZE] = 0;
    const auto model = env->NewStringUTF(state.model);
    if (!model) {
        return nullptr;
    }
    const auto firmware = env->NewStringUTF(state.firmware);
    if (!firmware) {
        return nullptr;
    }
    const auto demo = env->NewStringUTF(di2_demo_profile(&state));
    if (!demo) {
        return nullptr;
    }
    return env->NewObject(type, constructor, state.phase, state.error, state.simulated != 0,
                          state.has_battery ? state.battery : -1, state.rear, state.rear_count,
                          state.unverified_front, state.front_count, state.left_cell,
                          state.right_cell, model, firmware, demo);
}
