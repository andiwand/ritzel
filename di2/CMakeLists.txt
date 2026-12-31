cmake_minimum_required(VERSION 3.21)
project(di2 LANGUAGES CXX)

set(CMAKE_CXX_EXTENSIONS OFF)

add_library(di2 STATIC src/telemetry.cpp)
add_library(di2::di2 ALIAS di2)
target_compile_features(di2 PUBLIC cxx_std_23)
target_include_directories(di2 PUBLIC include)
set_target_properties(di2 PROPERTIES POSITION_INDEPENDENT_CODE ON)

if(PROJECT_IS_TOP_LEVEL)
    include(CTest)
    if(BUILD_TESTING)
        add_executable(telemetry_test tests/telemetry_test.cpp)
        target_link_libraries(telemetry_test PRIVATE di2::di2)
        add_test(NAME telemetry COMMAND telemetry_test)
    endif()
endif()
