import React from "react";
import { Composition } from "remotion";
import { VeranoBalneario } from "./verano/Verano";
export const Root: React.FC = () => (
  <Composition id="VeranoBalneario" component={VeranoBalneario} durationInFrames={200} fps={25} width={1920} height={1080} />
);
