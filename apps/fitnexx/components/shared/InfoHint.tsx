import { Ionicons } from "@expo/vector-icons";
import { TouchableOpacity, View, type StyleProp, type ViewStyle } from "react-native";
import { colors } from "../../lib/theme";
import { showDialog } from "./Dialog";
import { SectionLabel } from "./ui";

/** Small info button that explains a label in one plain sentence. */
export default function InfoHint({ title, text }: { title: string; text: string }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`About ${title}`}
      hitSlop={12}
      onPress={() => showDialog(title, text)}
    >
      <Ionicons name="information-circle-outline" size={16} color={colors.textMuted} />
    </TouchableOpacity>
  );
}

/** A card's section label with its info hint beside it. */
export function HintedLabel({
  title,
  hint,
  style,
}: {
  title: string;
  hint: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: 6 }, style]}>
      <SectionLabel>{title}</SectionLabel>
      <InfoHint title={title} text={hint} />
    </View>
  );
}
