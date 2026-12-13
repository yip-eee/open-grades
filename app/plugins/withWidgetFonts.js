// Bundles the app's Archivo fonts into the iOS widget extension (ExpoWidgetsTarget), so widgets and
// the Live Activity can use font({ family: 'Archivo-Bold' }) and friends. expo-widgets has no option
// for this. It regenerates the extension folder and its Xcode target during prebuild, so this runs
// as a "finalized" mod, after every other mod has written its files.
const fs = require('fs');
const path = require('path');
const { withFinalizedMod } = require('expo/config-plugins');
const plist = require('@expo/plist').default;
const xcode = require('xcode');

const TARGET = 'ExpoWidgetsTarget';
const FONTS = [
  '@expo-google-fonts/archivo/400Regular/Archivo_400Regular.ttf',
  '@expo-google-fonts/archivo/600SemiBold/Archivo_600SemiBold.ttf',
  '@expo-google-fonts/archivo/700Bold/Archivo_700Bold.ttf',
  '@expo-google-fonts/archivo/800ExtraBold/Archivo_800ExtraBold.ttf',
  '@expo-google-fonts/archivo-narrow/600SemiBold/ArchivoNarrow_600SemiBold.ttf',
  '@expo-google-fonts/archivo-narrow/700Bold/ArchivoNarrow_700Bold.ttf',
];

function withWidgetFonts(config) {
  return withFinalizedMod(config, [
    'ios',
    async (config) => {
      const iosRoot = config.modRequest.platformProjectRoot;
      const targetDir = path.join(iosRoot, TARGET);
      if (!fs.existsSync(targetDir)) return config; // expo-widgets didn't make the extension

      // 1. Copy the font files next to the extension's sources.
      const names = FONTS.map((f) => {
        const src = require.resolve(f, { paths: [config.modRequest.projectRoot] });
        const name = path.basename(src);
        fs.copyFileSync(src, path.join(targetDir, name));
        return name;
      });

      // 2. Register them in the extension's Info.plist.
      const infoPath = path.join(targetDir, 'Info.plist');
      const info = plist.parse(fs.readFileSync(infoPath, 'utf8'));
      info.UIAppFonts = Array.from(new Set([...(info.UIAppFonts || []), ...names]));
      fs.writeFileSync(infoPath, plist.build(info));

      // 3. Add them to the extension target's Copy Bundle Resources phase.
      const projectDir = fs.readdirSync(iosRoot).find((f) => f.endsWith('.xcodeproj'));
      const pbxPath = path.join(iosRoot, projectDir, 'project.pbxproj');
      const project = xcode.project(pbxPath);
      project.parseSync();
      const target = project.pbxTargetByName(TARGET);
      const targetUuid = target && project.findTargetKey(TARGET);
      if (!targetUuid) return config;
      const objects = project.hash.project.objects;
      const hasPhase = (target.buildPhases || []).some((p) => objects.PBXResourcesBuildPhase && objects.PBXResourcesBuildPhase[p.value]);
      if (!hasPhase) project.addBuildPhase([], 'PBXResourcesBuildPhase', 'Resources', targetUuid);
      const groupKey = project.findPBXGroupKey({ name: TARGET }) || project.findPBXGroupKey({ path: TARGET });
      const refs = project.pbxFileReferenceSection();
      for (const name of names) {
        const already = Object.values(refs).some((r) => r && typeof r === 'object' && (r.path === name || r.path === `"${name}"`));
        if (already) continue;
        project.addResourceFile(name, { target: targetUuid }, groupKey);
      }
      // node-xcode writes placeholder attributes ("undefined", "unknown"); give Xcode clean font refs.
      for (const [key, ref] of Object.entries(project.pbxFileReferenceSection())) {
        if (!ref || typeof ref !== 'object' || key.endsWith('_comment')) continue;
        const p = String(ref.path || '').replace(/"/g, '');
        if (!names.includes(p)) continue;
        delete ref.fileEncoding;
        delete ref.explicitFileType;
        delete ref.includeInIndex;
        ref.lastKnownFileType = 'file';
      }
      fs.writeFileSync(pbxPath, project.writeSync());
      return config;
    },
  ]);
}

module.exports = withWidgetFonts;
