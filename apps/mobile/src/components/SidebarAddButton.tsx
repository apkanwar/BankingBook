import { View } from 'react-native';
import { router } from 'expo-router';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Button, Host, Menu } from '@expo/ui/swift-ui';
import {
  buttonBorderShape,
  buttonStyle,
  controlSize,
  frame,
  labelStyle,
  tint,
} from '@expo/ui/swift-ui/modifiers';

import { GlassIconButton } from './glass';
import { ADD_BUTTON_SIZE, useLayout } from '@/lib/layout';

// @expo/ui is a native module; fall back to a plain glass button without it.
const HAS_EXPO_UI = !!requireOptionalNativeModule('ExpoUI');

type Kind = 'expense' | 'income' | 'plan' | 'import';
/** Menu items: white icons on the dark menu. */
const ITEM = [tint('#ffffff')];

// The add route opens that form directly for a `kind`.
const add = (kind: Kind) => () => router.push({ pathname: '/add-menu', params: { kind } });

/**
 * The iPhone Duo's open-screen "+", at the bottom like the regular tab bar's:
 * in the vertical bar in landscape, the bottom-right corner in portrait (no
 * vertical bar there). Native header buttons always stack from the top of the
 * bar, so this is placed by the app, but it's a SwiftUI menu: the same dark
 * glass as the bar buttons and the same add actions as the folded "+" tab's
 * native menu (native-header's ADD_ACTIONS).
 */
export function SidebarAddButton() {
  const { sidebar, addButton } = useLayout();
  if (!sidebar) return null;
  // A box centered on the vertical bar's center line; the SwiftUI host fills it
  // and centers the button. It overlaps the bar's safe-area inset, which
  // SwiftUI would otherwise lay out around (squeezing the button off-center).
  const box = addButton.centerRight * 2;
  return (
    <View
      style={{
        position: 'absolute',
        right: 0,
        width: box,
        height: box,
        bottom: addButton.bottom - (box - ADD_BUTTON_SIZE) / 2,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {HAS_EXPO_UI ? (
        // Dark so the menu matches the folded one (whose window runs dark).
        <Host style={{ width: box, height: box }} ignoreSafeArea="all" colorScheme="dark">
          <Menu
            label="Add"
            systemImage="plus"
            modifiers={[
              labelStyle('iconOnly'),
              buttonStyle('glassProminent'),
              buttonBorderShape('circle'),
              controlSize('extraLarge'),
              tint('#1c1c1e'),
              frame({ width: box, height: box, alignment: 'center' }),
            ]}
          >
            {/* The Menu's dark tint (for the button's glass) would color these
                icons too; keep them white like the item text. */}
            <Button
              label="Add Expense"
              systemImage="receipt"
              onPress={add('expense')}
              modifiers={ITEM}
            />
            <Button
              label="Add Income"
              systemImage="wallet.bifold"
              onPress={add('income')}
              modifiers={ITEM}
            />
            <Button label="Create Plan" systemImage="flag" onPress={add('plan')} modifiers={ITEM} />
            <Button
              label="Import Transactions"
              systemImage="icloud.and.arrow.up"
              onPress={add('import')}
              modifiers={ITEM}
            />
          </Menu>
        </Host>
      ) : (
        <GlassIconButton
          icon="add"
          size={ADD_BUTTON_SIZE}
          onPress={() => router.push('/add-menu')}
        />
      )}
    </View>
  );
}
