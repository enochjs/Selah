import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const require = createRequire(import.meta.url);

it("starts in portrait while allowing an iOS fullscreen player to rotate", () => {
  const config = JSON.parse(
    execFileSync(
      process.execPath,
      [
        require.resolve("expo/bin/cli"),
        "config",
        "--type",
        "introspect",
        "--json",
      ],
      {
        cwd: fileURLToPath(new URL("../", import.meta.url)),
        encoding: "utf8",
        env: {
          ...process.env,
          EXPO_PUBLIC_BIBLE_SERVER_URL: "https://audio.example.test",
        },
      },
    ),
  );
  const { android, ios } = config._internal.modResults;
  expect(android.manifest.manifest.application[0].activity).toContainEqual(
    expect.objectContaining({
      $: expect.objectContaining({
        "android:name": ".MainActivity",
        "android:screenOrientation": "portrait",
      }),
    }),
  );
  expect(ios.infoPlist).toMatchObject({
    UIRequiresFullScreen: true,
    EXDefaultScreenOrientationMask: "UIInterfaceOrientationMaskPortrait",
    UISupportedInterfaceOrientations: [
      "UIInterfaceOrientationPortrait",
      "UIInterfaceOrientationLandscapeLeft",
      "UIInterfaceOrientationLandscapeRight",
    ],
    "UISupportedInterfaceOrientations~ipad": [
      "UIInterfaceOrientationPortrait",
      "UIInterfaceOrientationLandscapeLeft",
      "UIInterfaceOrientationLandscapeRight",
    ],
  });
});
