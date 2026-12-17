import React, { useState } from 'react';
import { Check, Copy, FolderTree, Cpu, ShieldCheck, Rocket, TestTube2 } from 'lucide-react';
import {
  ACCURACY_PROTOCOL_ROWS,
  NATIVE_CODE_FILES,
  NATIVE_PROJECT_TREE,
} from '../data/nativeCodeCatalog';

type SectionTab = 'architecture' | 'ios' | 'android' | 'testing' | 'release';

export const NativeDeliverablesView: React.FC = () => {
  const [section, setSection] = useState<SectionTab>('architecture');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyCode = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const visibleFiles = NATIVE_CODE_FILES.filter((f) =>
    section === 'ios' ? f.platform === 'ios' : section === 'android' ? f.platform === 'android' : f.platform === 'ci'
  );

  return (
    <div className="max-w-6xl mx-auto px-6 py-8 space-y-8">
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Native iOS &amp; Android Engineering Deliverables
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Clean MVVM architecture, Swift 6 / ARKit / RealityKit / SwiftData &amp; Kotlin / Compose / ARCore / Filament / Room source files.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'architecture', label: 'Architecture & Tree' },
              { id: 'ios', label: 'iOS (Swift 6)' },
              { id: 'android', label: 'Android (Kotlin)' },
              { id: 'testing', label: 'Accuracy & Tests' },
              { id: 'release', label: 'Build & Store Release' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                section === t.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {section === 'architecture' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-amber-500" />
              <h2 className="text-base font-semibold">Clean MVVM Architecture</h2>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <div className="font-semibold text-slate-900 dark:text-white">
                  1. Presentation Layer (SwiftUI HIG / Jetpack Compose M3)
                </div>
                <p className="text-slate-500 dark:text-slate-400 mt-1">
                  Full-screen AR surface, tracking-reactive center reticle, draggable anchor gestures, floating action dock, Calibration sheet, History search/sort, VoiceOver &amp; TalkBack announcements.
                </p>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <div className="font-semibold text-slate-900 dark:text-white">
                  2. Domain Layer (100% Pure Math — Zero AR Dependencies)
                </div>
                <p className="text-slate-500 dark:text-slate-400 mt-1">
                  Euclidean 3D distance, Newell 3D polygon area &amp; perimeter, 3-point law-of-cosines angle, vertical Y-delta height, trimmed-mean multi-frame outlier rejection, magnetic vertex/edge snapping, unit conversions, and linear calibration scale.
                </p>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <div className="font-semibold text-slate-900 dark:text-white">
                  3. AR &amp; On-Device ML Engine
                </div>
                <p className="text-slate-500 dark:text-slate-400 mt-1">
                  iOS: ARKit LiDAR mesh + smoothedSceneDepth with existingPlaneGeometry fallback + Vision/CoreML contour snapper. Android: ARCore DepthPoint API + Plane hit-test + Filament renderer + TFLite GPU edge delegate.
                </p>
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <div className="font-semibold text-slate-900 dark:text-white">
                  4. Data Layer (Offline-First + Optional Opt-In Sync)
                </div>
                <p className="text-slate-500 dark:text-slate-400 mt-1">
                  SwiftData (@Model) on iOS and Room + Hilt on Android store measurements, 3D anchor JSON, and PNG snapshots locally. Zero camera frames ever leave the device.
                </p>
              </div>
            </div>
          </section>

          <section className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FolderTree className="w-4 h-4 text-amber-500" />
                <h2 className="text-base font-semibold">Project Folder Structure</h2>
              </div>
              <button
                type="button"
                onClick={() => copyCode('tree', NATIVE_PROJECT_TREE)}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                {copiedId === 'tree' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedId === 'tree' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="p-4 rounded-lg bg-slate-950 text-slate-200 font-mono text-[11px] leading-relaxed overflow-x-auto border border-slate-800">
              {NATIVE_PROJECT_TREE}
            </pre>
          </section>
        </div>
      )}

      {(section === 'ios' || section === 'android') && (
        <div className="space-y-6">
          {visibleFiles.map((file) => (
            <section
              key={file.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <div>
                  <div className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
                    {file.path}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{file.summary}</p>
                </div>
                <button
                  type="button"
                  onClick={() => copyCode(file.id, file.code)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  {copiedId === file.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Source
                    </>
                  )}
                </button>
              </div>
              <pre className="p-5 bg-slate-950 text-slate-100 font-mono text-xs leading-relaxed overflow-x-auto">
                <code>{file.code}</code>
              </pre>
            </section>
          ))}
        </div>
      )}

      {section === 'testing' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <TestTube2 className="w-4 h-4 text-amber-500" />
              <h2 className="text-base font-semibold">
                Accuracy Test Protocol (10 cm, 50 cm, 1 m, 3 m across 3 Device Classes)
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Each target distance is measured 10 times under 400 lux studio lighting at 0.8 m–2.5 m standoff distance using a calibrated steel tape measure as ground truth. Mean absolute error (MAE) targets: &le;1.5% on LiDAR, &le;2.5% on non-LiDAR plane/depth fallback.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Ground-Truth Span</th>
                    <th className="py-2.5 px-4 font-medium">iPhone Pro (LiDAR Mesh)</th>
                    <th className="py-2.5 px-4 font-medium">Standard iPhone (Plane Raycast)</th>
                    <th className="py-2.5 pl-4 font-medium">Android (ARCore Depth API)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {ACCURACY_PROTOCOL_ROWS.map((row) => (
                    <tr key={row.span}>
                      <td className="py-3 pr-4 font-sans font-medium">{row.span}</td>
                      <td className="py-3 px-4 text-emerald-600 dark:text-emerald-400">{row.lidarPro}</td>
                      <td className="py-3 px-4">{row.iosPlane}</td>
                      <td className="py-3 pl-4 text-sky-600 dark:text-sky-400">{row.androidDepth}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-500" />
              <h2 className="text-base font-semibold">Privacy, Crash Reporting &amp; CI Verification</h2>
            </div>
            <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-2 list-disc pl-5">
              <li>
                <strong>Zero Frame Exfiltration:</strong> Camera RGB buffers and LiDAR/ARCore depth maps are processed strictly in volatile memory on-device. Only user-triggered saved PNG snapshots are stored locally in SwiftData / Room.
              </li>
              <li>
                <strong>Crash &amp; Performance Telemetry (Opt-In):</strong> Sentry / Firebase Crashlytics captures non-PII ARSession interruption codes, thermal throttling events, and frame drop histograms (&lt; 16.6 ms budget for 60 fps).
              </li>
              <li>
                <strong>Automated Unit &amp; UI Suites:</strong> Domain math is covered by Node/TypeScript tests, XCTest (`MeasurementMathTests.swift`), and JUnit (`MeasurementMathTest.kt`), plus XCUITest / Compose UI tests verifying permission gating and unit toggles.
              </li>
            </ul>
          </section>
        </div>
      )}

      {section === 'release' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <div className="flex items-center gap-2">
                <Rocket className="w-4 h-4 text-amber-500" />
                <h2 className="text-base font-semibold">iOS Build &amp; App Store Release</h2>
              </div>
              <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-2 list-decimal pl-5 leading-relaxed">
                <li>Open <code>native/ios/ARMeasure.xcodeproj</code> in Xcode 16.2+ (Swift 6 language mode enabled).</li>
                <li>Set <code>NSCameraUsageDescription</code> and <code>UIRequiredDeviceCapabilities = arkit</code> in <code>Info.plist</code>.</li>
                <li>Connect a physical iPhone/iPad (ARKit camera tracking requires real hardware; unit tests run on Simulator).</li>
                <li>Run <code>Cmd+U</code> to execute <code>MeasurementMathTests</code> and UI tests.</li>
                <li>Archive via <code>Product &gt; Archive</code> or trigger <code>bundle exec fastlane ios beta</code> to upload to TestFlight and App Store Connect.</li>
              </ol>
            </section>

            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <div className="flex items-center gap-2">
                <Rocket className="w-4 h-4 text-sky-500" />
                <h2 className="text-base font-semibold">Android Build &amp; Play Store Release</h2>
              </div>
              <ol className="text-xs text-slate-600 dark:text-slate-300 space-y-2 list-decimal pl-5 leading-relaxed">
                <li>Open <code>native/android/ARMeasure</code> in Android Studio Ladybug+ (JDK 17, AGP 8.7+, Kotlin 2.0+).</li>
                <li>Verify <code>CAMERA</code> permission and <code>com.google.ar.core = optional</code> (graceful capability fallback) in <code>AndroidManifest.xml</code>.</li>
                <li>Run <code>./gradlew testDebugUnitTest lintRelease</code> to verify pure math and Material 3 lint checks.</li>
                <li>Build signed App Bundle with <code>./gradlew bundleRelease</code> and upload <code>app-release.aab</code> to Google Play Console via Fastlane <code>supply</code>.</li>
              </ol>
            </section>
          </div>

          {visibleFiles.map((file) => (
            <section
              key={file.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
                  {file.path}
                </div>
                <button
                  type="button"
                  onClick={() => copyCode(file.id, file.code)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                >
                  {copiedId === file.id ? 'Copied' : 'Copy Workflow'}
                </button>
              </div>
              <pre className="p-5 bg-slate-950 text-slate-100 font-mono text-xs overflow-x-auto">
                <code>{file.code}</code>
              </pre>
            </section>
          ))}

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <h2 className="text-base font-semibold">Known Limitations &amp; Product Roadmap</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-600 dark:text-slate-300">
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white mb-1">Known Limitations</h3>
                <ul className="list-disc pl-4 space-y-1">
                  <li>Reflective glass, mirrors, and matte black surfaces scatter LiDAR IR and reduce depth confidence.</li>
                  <li>Long outdoor spans (&gt; 5 m) without visual texture accumulate VIO drift unless anchored to persistent planes.</li>
                  <li>Non-LiDAR devices require slow lateral parallax sweeps before plane estimation stabilizes.</li>
                </ul>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white mb-1">Roadmap (Q1–Q3)</h3>
                <ul className="list-disc pl-4 space-y-1">
                  <li><strong>RoomPlan Floorplan Scan:</strong> Automated parametric wall, door, and window extraction on iOS LiDAR.</li>
                  <li><strong>USDZ / GLB 3D Export:</strong> Export measured 3D geometry and annotations into CAD/Blender workflows.</li>
                  <li><strong>Object Auto-Detection:</strong> Bounding-box dimensioning for packages, furniture, and doorways in one tap.</li>
                </ul>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
