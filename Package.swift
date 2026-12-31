// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "RitzelDi2",
    platforms: [.macOS(.v14), .iOS(.v17)],
    products: [.library(name: "RitzelDi2", targets: ["RitzelDi2"])],
    targets: [
        .target(
            name: "Di2C",
            path: "di2",
            sources: ["src"],
            publicHeadersPath: "bridge",
            cxxSettings: [.headerSearchPath("include")]
        ),
        .target(name: "RitzelDi2", dependencies: ["Di2C"], path: "di2/apple/Sources"),
        .testTarget(name: "RitzelDi2Tests", dependencies: ["RitzelDi2"], path: "di2/apple/Tests"),
    ],
    cxxLanguageStandard: .cxx2b
)
