import type { ThemeColors } from "./theme-palettes";
import React, {
  useEffect,
  type PropsWithChildren,
  type ReactNode,
} from "react";
import {
  View,
  Text,
  Pressable,
  Modal,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Animated,
  type TextProps,
  type ViewStyle,
  type StyleProp,
  type ViewProps,
} from "react-native";
import { X, type LucideIcon } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useI18n } from "./i18n";
import { fonts, typeScale } from "./theme";
import { useTheme } from "./theme-context";
import { useDialogViewport } from "./use-dialog-viewport";
import { useDialogMotion } from "./use-dialog-motion";
import { registerDialog } from "./dialog-activity";

export function Txt({ style, ...props }: TextProps) {
  const { colors: c } = useTheme();
  return (
    <Text
      {...props}
      style={[
        { fontFamily: fonts.regular, color: c.text, fontSize: typeScale.body },
        style,
      ]}
    />
  );
}
export function Eyebrow({
  children,
  color,
}: PropsWithChildren<{ color?: string }>) {
  const { colors: c } = useTheme();
  return (
    <Txt
      style={{
        color: color ?? c.textMuted,
        fontSize: typeScale.caption,
        letterSpacing: 2,
        fontFamily: fonts.bold,
      }}
    >
      {children}
    </Txt>
  );
}
export function IconButton({
  icon: Icon,
  onPress,
  label,
  active = false,
  activeStyle = "icon",
  fillActive = false,
  visualSize,
  size = 19,
  targetWidth = 44,
  compact = false,
  disabled = false,
  style,
}: {
  icon: LucideIcon;
  onPress: () => void;
  label: string;
  active?: boolean;
  activeStyle?: "surface" | "icon";
  fillActive?: boolean;
  visualSize?: number;
  size?: number;
  targetWidth?: number;
  compact?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors: c } = useTheme();
  const dimensions = StyleSheet.flatten(style);
  const targetHeight = compact ? 32 : 44;
  const minTargetWidth = Math.max(32, targetWidth);
  const iconColor = active
    ? activeStyle === "icon"
      ? c.primary
      : c.onPrimary
    : c.textMuted;
  const icon = (
    <Icon
      size={size}
      color={iconColor}
      fill={active && fillActive ? iconColor : "none"}
      strokeWidth={1.7}
    />
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ hovered, pressed }) => [
        {
          width: minTargetWidth,
          height: targetHeight,
          borderRadius: 12,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor:
            active && activeStyle === "surface"
              ? visualSize
                ? "transparent"
                : c.primary
              : hovered
                ? c.surfaceMuted
                : "transparent",
          opacity: disabled ? 0.3 : pressed ? 0.65 : 1,
        },
        style,
        {
          width: Math.max(
            minTargetWidth,
            typeof dimensions?.width === "number"
              ? dimensions.width
              : minTargetWidth,
          ),
          height: Math.max(
            targetHeight,
            typeof dimensions?.height === "number"
              ? dimensions.height
              : targetHeight,
          ),
          minWidth: minTargetWidth,
          minHeight: targetHeight,
          flexShrink: 0,
        },
      ]}
    >
      {visualSize && activeStyle === "surface" ? (
        <View
          pointerEvents="none"
          style={{
            width: visualSize,
            height: visualSize,
            borderRadius: visualSize / 2,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: active ? c.primary : c.primarySoft,
          }}
        >
          {icon}
        </View>
      ) : (
        icon
      )}
    </Pressable>
  );
}
export function Button({
  children,
  onPress,
  icon: Icon,
  secondary = false,
  small = false,
  disabled = false,
  style,
  label,
}: PropsWithChildren<{
  onPress: () => void;
  icon?: LucideIcon;
  secondary?: boolean;
  small?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  label?: string;
}>) {
  const { colors: c } = useTheme();
  const dimensions = StyleSheet.flatten(style);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed, hovered }) => [
        {
          borderRadius: 10,
          paddingHorizontal: small ? 14 : 20,
          paddingVertical: small ? 10 : 14,
          flexDirection: "row",
          justifyContent: "center",
          alignItems: "center",
          gap: 9,
          backgroundColor: secondary ? c.surfaceMuted : c.primary,
          opacity: disabled ? 0.4 : pressed ? 0.7 : hovered ? 0.9 : 1,
        },
        style,
        {
          minHeight: Math.max(
            44,
            typeof dimensions?.minHeight === "number"
              ? dimensions.minHeight
              : 44,
          ),
          minWidth: Math.max(
            44,
            typeof dimensions?.minWidth === "number" ? dimensions.minWidth : 44,
          ),
        },
      ]}
    >
      {Icon && (
        <Icon
          size={16}
          color={secondary ? c.primary : c.onPrimary}
          strokeWidth={1.8}
        />
      )}
      <Txt
        style={{
          fontFamily: fonts.medium,
          color: secondary ? c.primary : c.onPrimary,
          fontSize: small ? typeScale.label : typeScale.body,
        }}
      >
        {children}
      </Txt>
    </Pressable>
  );
}
export function Panel({
  children,
  style,
  onLayout,
}: PropsWithChildren<{
  style?: StyleProp<ViewStyle>;
  onLayout?: ViewProps["onLayout"];
}>) {
  const { colors: c } = useTheme();
  return (
    <View
      onLayout={onLayout}
      style={[
        {
          backgroundColor: c.surface,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: c.border,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
export function Pill({
  children,
  active = false,
  onPress,
  disabled = false,
  tab = false,
  style,
}: PropsWithChildren<{
  active?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  tab?: boolean;
  style?: StyleProp<ViewStyle>;
}>) {
  const { colors: c } = useTheme();
  return (
    <Pressable
      accessibilityRole={tab ? "tab" : "button"}
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ hovered, pressed }) => [
        {
          minHeight: 44,
          minWidth: 44,
          justifyContent: "center",
          alignItems: "center",
          paddingVertical: 8,
          paddingHorizontal: 13,
          borderRadius: 8,
          backgroundColor: active
            ? c.primarySoft
            : hovered
              ? c.surfaceMuted
              : "transparent",
          opacity: disabled ? 0.4 : pressed ? 0.65 : 1,
        },
        style,
      ]}
    >
      <Txt
        style={[
          {
            color: active ? c.primary : c.textMuted,
            fontSize: typeScale.label,
            fontFamily: fonts.medium,
          },
          tab && { textAlign: "center", maxWidth: "100%" },
        ]}
      >
        {children}
      </Txt>
    </Pressable>
  );
}
export interface DialogHeaderControls {
  onClose: () => void;
  dismissible: boolean;
}

export function Dialog({
  visible,
  onClose,
  title,
  children,
  width = 540,
  presentation = "center",
  scrollable = true,
  header,
  footer,
  bodyStyle,
  keyboardAware = false,
  onDismiss,
  heightMode = "content",
  dismissible = true,
  trackActivity = true,
}: PropsWithChildren<{
  visible: boolean;
  onClose: () => void;
  title: string;
  width?: number;
  presentation?: "center" | "bottom";
  scrollable?: boolean;
  header?: ReactNode | ((controls: DialogHeaderControls) => ReactNode);
  footer?: ReactNode;
  bodyStyle?: StyleProp<ViewStyle>;
  keyboardAware?: boolean;
  onDismiss?: () => void;
  heightMode?: "content" | "large";
  dismissible?: boolean;
  trackActivity?: boolean;
}>) {
  const { colors: c } = useTheme();
  const s = dialogStyles(c);
  const { bi } = useI18n();
  const insets = useSafeAreaInsets();
  const close = () => {
    if (dismissible) onClose();
  };
  const motion = useDialogMotion(visible, presentation === "bottom", onDismiss);
  useEffect(() => {
    if (motion.modalVisible && trackActivity) return registerDialog();
  }, [motion.modalVisible, trackActivity]);
  const viewport = useDialogViewport(motion.modalVisible, keyboardAware);
  return (
    <Modal
      visible={motion.modalVisible}
      transparent
      accessibilityLabel={title}
      animationType="none"
      onRequestClose={close}
      onShow={motion.onShow}
      onDismiss={motion.onDismiss}
    >
      <KeyboardAvoidingView
        enabled={keyboardAware}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={[
          s.overlay,
          presentation === "bottom" && {
            justifyContent: "flex-end",
            padding: 0,
          },
          viewport,
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[s.backdrop, motion.backdropStyle]}
        />
        <View
          style={StyleSheet.absoluteFill}
          onStartShouldSetResponder={() => dismissible}
          onResponderRelease={close}
          accessible={false}
        />
        <Animated.View
          accessibilityViewIsModal
          style={[
            s.dialog,
            { width, maxWidth: "94%", maxHeight: "85%" },
            heightMode === "large" && { height: "82%" },
            presentation === "bottom" && {
              width: "100%",
              maxWidth: "100%",
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
              paddingBottom: insets.bottom,
            },
            motion.panelStyle,
          ]}
        >
          {(typeof header === "function"
            ? header({ onClose: close, dismissible })
            : header) ?? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                paddingHorizontal: 16,
                paddingVertical: 8,
                flexShrink: 0,
                gap: 8,
                borderBottomWidth: 1,
                borderBottomColor: c.border,
              }}
            >
              <Txt
                accessibilityRole="header"
                style={{ fontFamily: fonts.bold, fontSize: 18, flex: 1 }}
              >
                {title}
              </Txt>
              <IconButton
                icon={X}
                onPress={close}
                disabled={!dismissible}
                label={bi("关闭", "Close")}
              />
            </View>
          )}
          {scrollable ? (
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={{ flexShrink: 1 }}
              contentContainerStyle={[
                { paddingHorizontal: 20, paddingVertical: 16 },
                bodyStyle,
              ]}
            >
              {children}
            </ScrollView>
          ) : (
            <View
              style={[
                { flexShrink: 1, minHeight: 0 },
                {
                  flexGrow: heightMode === "large" ? 1 : 0,
                  flexBasis: heightMode === "large" ? 0 : "auto",
                },
                bodyStyle,
              ]}
            >
              {children}
            </View>
          )}
          {footer && <View style={{ flexShrink: 0 }}>{footer}</View>}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
export const inputStyle = (c: ThemeColors) =>
  ({
    borderWidth: 1,
    borderColor: c.border,
    backgroundColor: c.background,
    borderRadius: 10,
    padding: 14,
    fontFamily: fonts.regular,
    fontSize: 14,
    color: c.text,
  }) as const;
const dialogStyles = (c: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      flexGrow: 1,
      flexShrink: 1,
      flexBasis: 0,
      alignItems: "center",
      justifyContent: "center",
      padding: 12,
    },
    backdrop: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: c.overlay,
    },
    dialog: {
      backgroundColor: c.surface,
      borderRadius: 20,
      overflow: "hidden",
      boxShadow: c.dialogShadow,
    },
  });
