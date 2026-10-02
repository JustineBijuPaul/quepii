import type { ComponentType, ReactNode } from "react";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../theme";

type Props = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  edges?: Array<"top" | "right" | "bottom" | "left">;
};

/** SafeArea wrapper that avoids dual @types/react JSX conflicts in the monorepo. */
export function Screen({ children, style, edges }: Props) {
  const Comp = SafeAreaView as unknown as ComponentType<{
    style?: StyleProp<ViewStyle>;
    edges?: Array<"top" | "right" | "bottom" | "left">;
    children?: ReactNode;
  }>;
  return (
    <Comp style={[styles.safe, style]} edges={edges}>
      {children}
    </Comp>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
});
