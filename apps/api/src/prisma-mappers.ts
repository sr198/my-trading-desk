import type { SetupType } from "@my-trading-desk/contracts";

export function toPrismaSetupType(setupType: SetupType) {
  const map = {
    "1A": "ONE_A",
    "1B": "ONE_B",
    "1C": "ONE_C",
    "2": "TWO",
    "3": "THREE",
    "4": "FOUR",
    "5A": "FIVE_A",
    "5B": "FIVE_B"
  } as const;

  return map[setupType];
}

export function fromPrismaSetupType(setupType: string): SetupType {
  const map: Record<string, SetupType> = {
    ONE_A: "1A",
    ONE_B: "1B",
    ONE_C: "1C",
    TWO: "2",
    THREE: "3",
    FOUR: "4",
    FIVE_A: "5A",
    FIVE_B: "5B"
  };

  return map[setupType] ?? "1A";
}
