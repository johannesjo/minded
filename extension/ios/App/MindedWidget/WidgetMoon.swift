//
//  WidgetMoon.swift
//  MindedWidget
//
//  The moon's phase for the widget - the Swift twin of the Android
//  `widget/WidgetMoon.kt`, and a port of the app's lunarPhase.ts + moonShadow.ts.
//  In the app the night companion is tonight's moon, a crescent or a gibbous with
//  its dark side veiled by earthshine; a widget that always drew a full moon would
//  be a second, different moon on the home screen. There is only ever one.
//
//  `luneOutline` gives the lit lune's outline in disc units (0..100 across the
//  disc's box, y down); `CompanionSun` fills everything else on the disc with the
//  earthshine, its edge soft and the light beside it grazing. Pure logic, mirroring the Kotlin one-to-one (the
//  JVM `WidgetMoonTest` covers the shared arithmetic; widgetSolarMirror.test.ts
//  pins the constants to the TS).
//

import Foundation
import CoreGraphics

enum WidgetMoon {

    static let synodicMonthDays = 29.530588853

    /// The new moon of 2000-01-06 18:14 UTC - lunarPhase.ts's reference epoch.
    private static let referenceNewMoon = Date(timeIntervalSince1970: 947_182_440)

    /// The earthshine at nightfall: the dark side's colour and how much it veils.
    /// The app's, a third of the way to its blue hour, as the card's sky is.
    static let earthshineRGB = (r: 0x21, g: 0x34, b: 0x5D)
    static let earthshineOpacity = 0.94

    /// The same where the sky behind is a full night's: in the middle of a card it
    /// is darker than where the moon stands in the app, and out on a wallpaper
    /// there is no telling. A dark side much lighter than its sky reads as a coin.
    static let earthshineDeepRGB = (r: 0x08, g: 0x15, b: 0x36)
    static let earthshineDeepOpacity = 0.94

    /// The night side is laid down twice: its edge, and a wide, faint one over the
    /// lit side, where the sun only grazes the ground. The softness of each is a
    /// gaussian's σ, in disc units (of 100).
    static let edgeBlur: CGFloat = 1.5
    static let grazingBlur: CGFloat = 8
    static let grazingOpacity = 0.55

    /// How far past the lit limb the light may reach before the blur, at most.
    private static let limbMargin = 20.0

    /// How far the moon leans, in degrees (moonShadow.ts TILT_DEGREES): the lit
    /// side tips down toward the sun below the horizon, on whichever side it is.
    private static let tiltDegrees = 22.0

    /// Above this lit fraction the shadow is a hairline: draw a plain full moon.
    private static let fullMoonIllumination = 0.99

    /// The halo's lean and tuck (moonShadow.ts), px on the app's 80px disc.
    private static let haloLean = 15.0
    private static let haloTuck = 13.0
    private static let haloSliver = 0.05
    private static let newMoonTuck = 0.15
    private static let appDiscPx = 80.0

    /// Points per half-ellipse of the outline.
    private static let segments = 32

    struct Phase {
        let cycle: Double
        let illumination: Double
        let isWaxing: Bool
    }

    /// Where the moon's glow stands, in disc units: how far its centre leans out
    /// from the disc's, and how far its edge draws in behind the disc's rim.
    struct Halo {
        var dx: CGFloat = 0
        var dy: CGFloat = 0
        var tuck: CGFloat = 0
    }

    /// What sets tonight's moon apart from a full one.
    struct Face {
        let outline: [CGPoint]
        let halo: Halo
    }

    /// Nil at (near) full moon.
    static func face(_ phase: Phase, isSouthernHemisphere: Bool) -> Face? {
        guard let outline = luneOutline(phase, isSouthernHemisphere: isSouthernHemisphere) else {
            return nil
        }
        return Face(outline: outline, halo: halo(phase, isSouthernHemisphere: isSouthernHemisphere))
    }

    /// The glow leans to the lit side and, the thinner the moon, draws in behind
    /// the disc: a crescent shines along its edge, its dark limb casts nothing
    /// (moonShadow.ts moonHaloLeanFor).
    static func halo(_ phase: Phase, isSouthernHemisphere: Bool) -> Halo {
        let dark = max(0, 1 - phase.illumination)
        let sliver = min(1, phase.illumination / haloSliver)
        let lean = haloLean * sliver * pow(dark, 0.6)
        let tuck = haloTuck * (newMoonTuck + (1 - newMoonTuck) * sliver) * dark
        let side: Double = phase.isWaxing == isSouthernHemisphere ? -1 : 1
        let unit = 100 / appDiscPx
        let tilt = tiltDegrees * Double.pi / 180
        return Halo(
            dx: CGFloat(side * lean * cos(tilt) * unit),
            dy: CGFloat(lean * sin(tilt) * unit),
            tuck: CGFloat(tuck * unit)
        )
    }

    static func phase(at date: Date) -> Phase {
        let days = date.timeIntervalSince(referenceNewMoon) / 86_400
        let r = days.truncatingRemainder(dividingBy: synodicMonthDays)
        let age = r < 0 ? r + synodicMonthDays : r
        let cycle = age / synodicMonthDays
        return Phase(
            cycle: cycle,
            illumination: (1 - cos(2 * Double.pi * cycle)) / 2,
            isWaxing: cycle < 0.5
        )
    }

    /// The lit lune's outline (see the Kotlin twin): out along the limb from the
    /// top pole to the bottom one, then back up the terminator. Nil at (near)
    /// full moon. Lit on the right while waxing in the north, mirrored otherwise.
    static func luneOutline(_ phase: Phase, isSouthernHemisphere: Bool) -> [CGPoint]? {
        if phase.illumination >= fullMoonIllumination { return nil }
        let c = cos(2 * Double.pi * phase.cycle) // 1 new … -1 full
        let rx = 50 * abs(c)
        let bulge: Double = c > 0 ? 1 : -1
        let litWidth = 50 * (1 - c)
        let rLimb = 50 + min(limbMargin, 2 * litWidth)
        let mirror = phase.isWaxing == isSouthernHemisphere

        var points: [CGPoint] = []
        points.reserveCapacity(2 * segments + 2)
        let tiltCos = cos(tiltDegrees * Double.pi / 180)
        let tiltSin = sin(tiltDegrees * Double.pi / 180)
        func add(_ x: Double, _ y: Double) {
            // Lean about the disc's centre first, then mirror - so the light
            // tips down on both sides.
            let leanX = 50 + (x - 50) * tiltCos - (y - 50) * tiltSin
            let leanY = 50 + (x - 50) * tiltSin + (y - 50) * tiltCos
            points.append(CGPoint(x: mirror ? 100 - leanX : leanX, y: leanY))
        }
        for i in 0...segments {
            let t = -Double.pi / 2 + Double.pi * Double(i) / Double(segments)
            add(50 + rLimb * cos(t), 50 + 50 * sin(t))
        }
        for i in 0...segments {
            let t = Double.pi / 2 - Double.pi * Double(i) / Double(segments)
            add(50 + bulge * rx * cos(t), 50 + 50 * sin(t))
        }
        return points
    }
}
