import { Colors } from "@/constants/Colors";
import { useColorScheme } from "@/hooks/useColorScheme";

export function useTheme() {
  return Colors[useColorScheme() ?? "light"];
}
