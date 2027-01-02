//
//  WidgetStars.swift
//  MindedWidget
//
//  The stars of the night card - the Swift twin of the Android `WidgetStars.kt`:
//  the app's night sky (nightStarField.ts) at a card's size, with the same
//  constellation of the season standing in it.
//
//  A card has a shape of its own, so its sky does too: the scattered stars follow
//  the app's laws of brightness and place but are not the same ones, and the
//  figure takes an upper corner, as large as the moon in the middle leaves room
//  for. It is never stretched - which is why none of this is in the baked sky.
//

import SwiftUI

enum WidgetStars {
    /// One star, in points. A glowing one falls off to nothing at `radius`.
    struct Star {
        let x: Double
        let y: Double
        let radius: Double
        let opacity: Double
        let rgb: Int
        let isGlow: Bool
    }

    struct FigureStar {
        let x: Double
        let y: Double
        let brightness: Double
        let rgb: Int
    }

    /// A constellation: its stars in degrees from its middle, and the app's points
    /// per degree.
    struct Figure {
        let scale: Double
        let stars: [FigureStar]
    }

    /// How far the stars are out on the dark faces (the app's starDepth).
    private static let nightDepth = 1.0
    private static let nightfallDepth = 0.4
    private static let blueHourDepth = 0.2

    // The app's constellations (sky/widgetConstellations.ts, which says how to
    // read these; widgetSolarMirror.test.ts pins them).
    private static let figures: [String] = [
        "7 3.88,8.28,9.02,ffffff -6.33,-7.50,7.58,ffdcb8 1.22,-6.38,4.48,cfdeff "
            + "-1.56,1.20,4.36,cfdeff -2.69,1.94,4.07,cfdeff -0.50,0.30,3.42,cfdeff "
            + "-4.45,9.79,3.69,cfdeff -1.37,5.93,2.66,cfdeff -1.32,5.22,1.58,ffffff "
            + "1.38,2.40,2.03,cfdeff -1.29,-10.03,1.87,cfdeff 10.14,-7.10,2.19,fff1dc "
            + "9.80,-5.70,1.74,cfdeff 9.01,-2.47,1.72,cfdeff 9.95,-9.11,1.28,ffffff",
        "8.5 9.51,-7.26,5.39,ffdcb8 11.35,-2.09,4.12,ffffff 4.47,2.07,3.99,ffffff "
            + "1.17,-1.05,2.68,ffffff -4.20,-0.19,5.44,ffffff -8.61,0.14,4.32,ffffff "
            + "-8.78,0.04,1.94,ffffff -13.74,4.79,5.22,cfdeff",
        "7 14.04,-2.65,11.05,ffffff 10.44,4.21,2.52,ffffff 12.25,3.29,2.29,ffffff "
            + "12.67,-1.17,1.55,ffffff 10.79,-0.16,1.55,ffdcb8 -9.55,-8.63,6.30,ffffff "
            + "-6.55,-3.08,4.07,fff1dc -12.22,2.66,3.61,ffdcb8 0.53,-7.68,2.99,ffffff "
            + "-1.70,2.40,1.87,ffdcb8 3.87,9.56,2.71,ffdcb8",
        "12 6.50,0.23,4.52,ffffff 2.69,3.37,4.61,ffdcb8 0.40,-0.72,4.12,cfdeff "
            + "-3.20,-0.40,3.74,ffffff -6.03,-4.32,2.71,cfdeff 1.45,2.15,2.64,fff1dc "
            + "3.07,-3.09,1.89,ffffff",
        "7 -3.88,-8.28,9.02,ffffff 6.33,7.50,7.58,ffdcb8 -1.22,6.38,4.48,cfdeff "
            + "1.56,-1.20,4.36,cfdeff 2.69,-1.94,4.07,cfdeff 0.50,-0.30,3.42,cfdeff "
            + "4.45,-9.79,3.69,cfdeff 1.37,-5.93,2.66,cfdeff 1.32,-5.22,1.58,ffffff "
            + "-1.38,-2.40,2.03,cfdeff 1.29,10.03,1.87,cfdeff -10.14,7.10,2.19,fff1dc "
            + "-9.80,5.70,1.74,cfdeff -9.01,2.47,1.72,cfdeff -9.95,9.11,1.28,ffffff",
        "11 6.48,3.33,5.96,cfdeff 4.58,-0.50,4.78,cfdeff 7.18,-2.69,4.01,ffdcb8 "
            + "8.91,-0.60,2.34,cfdeff 7.71,0.82,1.63,ffdcb8 -9.16,1.67,9.63,fff1dc "
            + "-4.92,0.24,6.42,cfdeff",
    ]
    private static let months = "000111222330444555555544"

    // nightStarField.ts
    private static let areaPerStar = 235.0
    private static let horizon = 0.74
    private static let thinning = 0.42
    private static let glowFrom = 3.2
    private static let starFadeSpan = 0.2
    private static let scatteredFrom = 2.0
    private static let scatteredShare = 0.25
    private static let besideFigure = 1.3
    private static let figureBerth = 30.0
    private static let starTint = 0xE6EDFF
    private static let seed: UInt32 = 29

    /// Between the figure and the card's edge.
    private static let margin = 16.0

    /// The moon's berth: past the brightest of its halo, and never a close call.
    private static let moonBerthRadii = 1.4
    private static let moonBerthMin = 40.0

    /// What stands in the sky at a date. One figure from dusk to dawn: the small
    /// hours still belong to the evening the night began in.
    static func figure(
        at date: Date,
        isSouthernHemisphere: Bool,
        calendar: Calendar = .current
    ) -> Figure {
        let evening = date.addingTimeInterval(-12 * 60 * 60)
        let month = calendar.component(.month, from: evening)
        let digit = Array(months)[month - 1 + (isSouthernHemisphere ? 12 : 0)]
        let parts = figures[digit.wholeNumberValue ?? 0].split(separator: " ")
        let stars: [FigureStar] = parts.dropFirst().map { star in
            let values = star.split(separator: ",")
            return FigureStar(
                x: Double(values[0]) ?? 0,
                y: Double(values[1]) ?? 0,
                brightness: Double(values[2]) ?? 1,
                rgb: Int(values[3], radix: 16) ?? starTint
            )
        }
        return Figure(scale: Double(parts[0]) ?? 1, stars: stars)
    }

    /// The figure in an upper corner, at the largest scale that clears the moon.
    private static func place(
        _ figure: Figure, width: Double, height: Double, moonBerth: Double
    ) -> Figure {
        let xs = figure.stars.map { $0.x }
        let ys = figure.stars.map { $0.y }
        let left = xs.min() ?? 0
        let right = xs.max() ?? 0
        let top = ys.min() ?? 0
        let bottom = ys.max() ?? 0
        var scale = figure.scale * 1.15
        while true {
            for isRight in [true, false] {
                let x0 = isRight ? width - margin - right * scale : margin - left * scale
                let y0 = margin - top * scale
                let stars = figure.stars.map { star in
                    FigureStar(
                        x: x0 + star.x * scale,
                        y: y0 + star.y * scale,
                        brightness: star.brightness,
                        rgb: star.rgb
                    )
                }
                let isClear = y0 + bottom * scale <= height * horizon && stars.allSatisfy { star in
                    star.x >= margin - 1 && star.x <= width - margin + 1
                        && hypot(star.x - width / 2, star.y - height / 2) >= moonBerth
                }
                if isClear || scale < 1 { return Figure(scale: scale, stars: stars) }
            }
            scale *= 0.96
        }
    }

    /// mulberry32, the app's own.
    private struct Scatter {
        var seed: UInt32

        mutating func next() -> Double {
            seed = seed &+ 0x6d2b_79f5
            var t = (seed ^ (seed >> 15)) &* (1 | seed)
            t = (t &+ (t ^ (t >> 7)) &* (61 | t)) ^ t
            return Double(t ^ (t >> 14)) / 4294967296
        }
    }

    private static func clamp01(_ v: Double) -> Double { min(1, max(0, v)) }

    private static func smooth(_ v: Double) -> Double {
        let t = clamp01(v)
        return t * t * (3 - 2 * t)
    }

    private static func visibility(rank: Double, depth: Double) -> Double {
        clamp01((depth - rank * (1 - starFadeSpan)) / starFadeSpan)
    }

    /// The stars of a card `width` x `height` with a moon of `moonRadius` in its
    /// middle.
    static func stars(
        width: Double, height: Double, moonRadius: Double, figure: Figure, sky: WidgetSky
    ) -> [Star] {
        let depth: Double
        switch sky {
        case .nightfall: depth = nightfallDepth
        case .blueHour: depth = blueHourDepth
        default: depth = nightDepth
        }
        let moonBerth = max(moonRadius * moonBerthRadii, moonBerthMin)
        let placed = place(figure, width: width, height: height, moonBerth: moonBerth)
        // A small figure has finer stars, or its glows would run together.
        let fineness = min(1, max(0.55, placed.scale / figure.scale))
        var stars: [Star] = []
        for star in placed.stars {
            let rank = pow(star.brightness, -2.5) / 3.6
            let visible = visibility(rank: rank, depth: depth)
            if let drawn = drawn(star, visibility: visible, fineness: fineness) { stars.append(drawn) }
        }

        var random = Scatter(seed: seed)
        let perRest = width * height * horizon / areaPerStar
        for i in 0..<Int(perRest.rounded()) {
            let rank = (Double(i + placed.stars.count) + 0.5) / perRest
            let law = pow(3.6 * rank, -0.4)
            let brightness = min(law, scatteredFrom) + scatteredShare * max(0, law - scatteredFrom)
            var x = 0.0
            var y = 0.0
            var isPlaced = false
            while !isPlaced {
                x = random.next() * width
                y = random.next() * horizon
                let isBeside = brightness > besideFigure
                    && (hypot(x - width / 2, y * height - height / 2) < moonBerth
                        || placed.stars.contains { star in
                            hypot(star.x - x, star.y - y * height) < figureBerth * fineness
                        })
                let isThere = random.next() < smooth((horizon - y) / (horizon - thinning))
                isPlaced = isThere && !isBeside
            }
            let star = FigureStar(x: x, y: y * height, brightness: brightness, rgb: starTint)
            let visible = visibility(rank: rank, depth: depth)
            if let drawn = drawn(star, visibility: visible, fineness: 1) { stars.append(drawn) }
        }
        return stars
    }

    /// A star as the app draws one of its brightness (nightStarsLayerAt).
    private static func drawn(_ star: FigureStar, visibility: Double, fineness: Double) -> Star? {
        let b = star.brightness
        let isGlow = b >= glowFrom
        let radius = isGlow
            ? min(9, 2.4 + 0.75 * b) * fineness
            : min(1.6, 0.7 + 0.35 * (b - 0.65)) / 2
        let light = isGlow ? min(1, 0.45 + 0.1 * b) : min(1, 0.4 * pow(b, 1.3))
        let opacity = visibility * light
        guard opacity >= 0.02 else { return nil }
        return Star(
            x: star.x, y: star.y, radius: radius, opacity: opacity, rgb: star.rgb, isGlow: isGlow
        )
    }
}

/// The stars, filling the card they are given.
struct WidgetStarsView: View {
    let figure: WidgetStars.Figure
    let moonRadius: Double
    let sky: WidgetSky

    var body: some View {
        GeometryReader { geo in
            let stars = WidgetStars.stars(
                width: Double(geo.size.width),
                height: Double(geo.size.height),
                moonRadius: moonRadius,
                figure: figure,
                sky: sky
            )
            let glows = stars.filter { $0.isGlow }
            let looks = Self.alike(stars.filter { !$0.isGlow })
            ZStack {
                ForEach(Array(looks.keys), id: \.self) { look in
                    Self.dots(looks[look] ?? [])
                        .fill(Self.color(look.rgb).opacity(Double(look.opacity) / 20))
                }
                ForEach(Array(glows.indices), id: \.self) { i in
                    Self.glow(glows[i])
                }
            }
        }
    }

    /// Stars that look alike are one path: a card holds a few hundred.
    private struct Look: Hashable {
        let rgb: Int
        let opacity: Int
    }

    private static func alike(_ dots: [WidgetStars.Star]) -> [Look: [WidgetStars.Star]] {
        Dictionary(grouping: dots) { dot in
            Look(rgb: dot.rgb, opacity: max(1, Int((dot.opacity * 20).rounded())))
        }
    }

    private static func dots(_ stars: [WidgetStars.Star]) -> Path {
        Path { path in
            for star in stars {
                path.addEllipse(in: CGRect(
                    x: star.x - star.radius,
                    y: star.y - star.radius,
                    width: star.radius * 2,
                    height: star.radius * 2
                ))
            }
        }
    }

    /// How a point of light falls off (the glows of nightStarField.ts).
    private static func glow(_ star: WidgetStars.Star) -> some View {
        let color = color(star.rgb)
        return Circle()
            .fill(
                RadialGradient(
                    gradient: Gradient(stops: [
                        .init(color: color, location: 0),
                        .init(color: color.opacity(0.95), location: 0.1),
                        .init(color: color.opacity(0.45), location: 0.18),
                        .init(color: color.opacity(0.16), location: 0.3),
                        .init(color: color.opacity(0.05), location: 0.55),
                        .init(color: color.opacity(0), location: 1),
                    ]),
                    center: .center,
                    startRadius: 0,
                    endRadius: CGFloat(star.radius)
                )
            )
            .frame(width: CGFloat(star.radius * 2), height: CGFloat(star.radius * 2))
            .opacity(star.opacity)
            .position(x: CGFloat(star.x), y: CGFloat(star.y))
    }

    private static func color(_ rgb: Int) -> Color {
        Color(
            .sRGB,
            red: Double(rgb >> 16 & 0xFF) / 255,
            green: Double(rgb >> 8 & 0xFF) / 255,
            blue: Double(rgb & 0xFF) / 255,
            opacity: 1
        )
    }
}
