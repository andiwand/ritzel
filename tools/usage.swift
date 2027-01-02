// Extract only the percentages on the English Cyclist 5.4.8 gear usage screen.
import Foundation
import Vision

struct Label {
    let text: String
    let x: CGFloat
    let y: CGFloat
}

struct Usage: Encodable {
    let top: Int
    let low: Int
    let rear: [Int]
}

enum ScreenError: Error { case unreadable }

func readUsage(_ labels: [Label]) throws -> Usage {
    guard labels.contains(where: { $0.text == "GEARUSAGERATE" }),
          labels.contains(where: { $0.text == "REARSHIFTINGUNIT" }) else {
        throw ScreenError.unreadable
    }
    func percent(_ key: String) throws -> Int {
        let row = labels.filter { $0.x < 0.3 && $0.text == key && $0.y > 0.23 }
        guard row.count == 1 else { throw ScreenError.unreadable }
        let cells = labels.filter { $0.x > 0.8 && abs($0.y - row[0].y) < 0.012 }
        guard cells.count == 1 else { throw ScreenError.unreadable }
        let text = cells[0].text
        let digits = text.hasSuffix("%") ? String(text.dropLast()) : text
        guard let value = Int(digits), (0...100).contains(value), String(value) == digits else {
            throw ScreenError.unreadable
        }
        return value
    }
    let top = try percent("TOP")
    let low = try percent("LOW")
    let rear = try (1...12).map { try percent("\($0)GEAR") }
    // Allow half a percentage point of rounding per rear gear.
    guard top + low == 100, (94...106).contains(rear.reduce(0, +)) else {
        throw ScreenError.unreadable
    }
    return Usage(top: top, low: low, rear: rear)
}

do {
    guard CommandLine.arguments.count == 2 else { throw ScreenError.unreadable }
    let request = VNRecognizeTextRequest()
    request.usesLanguageCorrection = false
    request.recognitionLevel = .accurate
    let input = URL(fileURLWithPath: CommandLine.arguments[1])
    try VNImageRequestHandler(url: input).perform([request])
    let labels = (request.results ?? []).compactMap { item -> Label? in
        guard let value = item.topCandidates(1).first?.string else { return nil }
        return Label(text: value.uppercased().filter { !$0.isWhitespace },
                     x: item.boundingBox.midX, y: item.boundingBox.midY)
    }
    let usage = try readUsage(labels)
    let json = try JSONEncoder().encode(usage)
    FileHandle.standardOutput.write(json)
} catch {
    FileHandle.standardError.write(Data("Expected one English Cyclist gear usage screenshot.\n".utf8))
    exit(1)
}
