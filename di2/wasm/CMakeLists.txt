if(NOT EMSCRIPTEN)
    message(FATAL_ERROR "Configure DI2_WASM using emcmake")
endif()

set(dist "${CMAKE_CURRENT_BINARY_DIR}/dist")
add_executable(ritzel_wasm bindings.cpp)
target_link_libraries(ritzel_wasm PRIVATE di2::di2)
target_link_options(ritzel_wasm PRIVATE
    -lembind -sMODULARIZE=1 -sEXPORT_ES6=1 -sENVIRONMENT=web,worker,node -sFILESYSTEM=0)
set_target_properties(ritzel_wasm PROPERTIES
    OUTPUT_NAME di2 SUFFIX .mjs RUNTIME_OUTPUT_DIRECTORY "${dist}")

foreach(file package.json index.js link.js index.d.ts README.md)
    configure_file("${file}" "${dist}/${file}" COPYONLY)
endforeach()
configure_file(../../LICENSE "${dist}/LICENSE" COPYONLY)

if(BUILD_TESTING)
    find_program(NODE node REQUIRED NO_CMAKE_FIND_ROOT_PATH)
    add_test(NAME js COMMAND "${NODE}" --test "${CMAKE_CURRENT_SOURCE_DIR}/session.test.mjs"
        "${CMAKE_CURRENT_SOURCE_DIR}/link.test.mjs")
    set_tests_properties(js PROPERTIES WORKING_DIRECTORY "${dist}")
endif()
