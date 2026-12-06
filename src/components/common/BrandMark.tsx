/**
 * Logo officiel animé GERETOU — « Portefeuille Unifié & Flux » (Proposition 2).
 * Animations fluides multi-étapes (React Native Animated, compatible Android / iOS / Web) :
 * 1. Apparition douce du badge (fade + scale-up) et respiration légère.
 * 2. Reflet diagonal subtil qui traverse le portefeuille.
 * 3. Pièce dorée qui se pose dans le fermoir « G » avec rebond + halo pulsant.
 */

import React, { useEffect, useRef } from 'react';
import { StyleSheet, Animated, Easing, View } from 'react-native';
import Svg, { Rect, Path, Defs, LinearGradient, Stop } from 'react-native-svg';
import { colors } from '../../theme/tokens';

export interface BrandMarkProps {
  size?: number;
  /** Conservé pour compatibilité (« badge » | « ring »). */
  variant?: 'badge' | 'ring';
  /** Anime le logo (entrée, reflet, pièce dorée et halo). */
  animated?: boolean;
}

export const BrandMark: React.FC<BrandMarkProps> = ({
  size = 96,
  variant = 'badge',
  animated = false,
}) => {
  const dotSize = Math.round(size * 0.13);

  const containerScale = useRef(new Animated.Value(animated ? 0.84 : 1)).current;
  const containerOpacity = useRef(new Animated.Value(animated ? 0 : 1)).current;
  const floatY = useRef(new Animated.Value(0)).current;
  const dotScale = useRef(new Animated.Value(animated ? 0 : 1)).current;
  const dotDropY = useRef(new Animated.Value(animated ? -Math.round(size * 0.14) : 0)).current;
  const dotPulse = useRef(new Animated.Value(1)).current;
  const haloScale = useRef(new Animated.Value(1)).current;
  const haloOpacity = useRef(new Animated.Value(0)).current;
  const sheenX = useRef(new Animated.Value(-size * 1.4)).current;

  useEffect(() => {
    if (!animated) return;

    // 1. Entrée du badge
    Animated.parallel([
      Animated.timing(containerOpacity, {
        toValue: 1,
        duration: 480,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(containerScale, {
        toValue: 1,
        friction: 7,
        tension: 85,
        useNativeDriver: true,
      }),
    ]).start(() => {
      // 2. La pièce or tombe et rebondit dans le G
      Animated.parallel([
        Animated.spring(dotScale, {
          toValue: 1,
          friction: 5,
          tension: 120,
          useNativeDriver: true,
        }),
        Animated.spring(dotDropY, {
          toValue: 0,
          friction: 6,
          tension: 110,
          useNativeDriver: true,
        }),
      ]).start(() => {
        // 3. Respiration de la pièce or + halo + flottement doux + reflet diagonal
        Animated.loop(
          Animated.sequence([
            Animated.parallel([
              Animated.timing(dotPulse, {
                toValue: 1.18,
                duration: 1100,
                easing: Easing.inOut(Easing.quad),
                useNativeDriver: true,
              }),
              Animated.timing(haloScale, {
                toValue: 2.0,
                duration: 1100,
                easing: Easing.out(Easing.quad),
                useNativeDriver: true,
              }),
              Animated.sequence([
                Animated.timing(haloOpacity, {
                  toValue: 0.5,
                  duration: 250,
                  useNativeDriver: true,
                }),
                Animated.timing(haloOpacity, {
                  toValue: 0,
                  duration: 850,
                  useNativeDriver: true,
                }),
              ]),
            ]),
            Animated.parallel([
              Animated.timing(dotPulse, {
                toValue: 1,
                duration: 1100,
                easing: Easing.inOut(Easing.quad),
                useNativeDriver: true,
              }),
              Animated.timing(haloScale, {
                toValue: 1,
                duration: 50,
                useNativeDriver: true,
              }),
            ]),
          ])
        ).start();

        if (size >= 56) {
          Animated.loop(
            Animated.sequence([
              Animated.timing(floatY, {
                toValue: -2.5,
                duration: 1600,
                easing: Easing.inOut(Easing.sin),
                useNativeDriver: true,
              }),
              Animated.timing(floatY, {
                toValue: 0,
                duration: 1600,
                easing: Easing.inOut(Easing.sin),
                useNativeDriver: true,
              }),
            ])
          ).start();
        }

        Animated.loop(
          Animated.sequence([
            Animated.timing(sheenX, {
              toValue: size * 1.6,
              duration: 950,
              easing: Easing.inOut(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.delay(2400),
            Animated.timing(sheenX, {
              toValue: -size * 1.4,
              duration: 0,
              useNativeDriver: true,
            }),
          ])
        ).start();
      });
    });
  }, [
    animated,
    size,
    containerOpacity,
    containerScale,
    floatY,
    dotScale,
    dotDropY,
    dotPulse,
    haloScale,
    haloOpacity,
    sheenX,
  ]);

  const combinedDotScale = Animated.multiply(dotScale, dotPulse);
  const radius = variant === 'ring' ? size * 0.24 : size * 0.22;

  return (
    <Animated.View
      style={[
        styles.box,
        {
          width: size,
          height: size,
          borderRadius: radius,
          transform: [{ scale: containerScale }, { translateY: floatY }],
          opacity: containerOpacity,
        },
      ]}
      accessibilityLabel="Logo GERETOU"
    >
      <Svg width={size} height={size} viewBox="0 0 200 200">
        <Defs>
          <LinearGradient id="geretou-brand-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#099F71" />
            <Stop offset="100%" stopColor="#0B4C36" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={200} height={200} rx={44} fill="url(#geretou-brand-grad)" />
        {/* Rabat supérieur du portefeuille */}
        <Path
          d="M44 64 C44 54 52 49 62 47 L118 37 C127 35 134 41 134 50 V55"
          fill="none"
          stroke="#D1FAE5"
          strokeWidth={8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Corps du portefeuille */}
        <Path
          d="M144 82 V70 C144 61 137 55 128 55 H56 C47 55 40 62 40 71 V134 C40 144 48 152 58 152 H128 C137 152 144 145 144 136 V125"
          fill="none"
          stroke="#D1FAE5"
          strokeWidth={8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Fermoir formant le G blanc */}
        <Path
          d="M150 92 H122 C110 92 103 99 103 108 C103 117 110 124 122 124 H147 V109 H129"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={13}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>

      {/* Reflet diagonal doux */}
      {animated ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.sheen,
            {
              width: size * 0.36,
              height: size * 1.6,
              transform: [{ translateX: sheenX }, { rotate: '24deg' }],
            },
          ]}
        />
      ) : null}

      {/* Halo doré pulsant autour de la pièce */}
      {animated ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: size * 0.545,
            top: size * 0.475,
            width: dotSize,
            height: dotSize,
            borderRadius: dotSize / 2,
            backgroundColor: colors.accent.warning,
            opacity: haloOpacity,
            transform: [{ scale: haloScale }],
          }}
        />
      ) : null}

      {/* Point or animé au centre du G */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: size * 0.545,
          top: size * 0.475,
          width: dotSize,
          height: dotSize,
          borderRadius: dotSize / 2,
          backgroundColor: colors.accent.warning,
          transform: [{ translateY: dotDropY }, { scale: combinedDotScale }],
        }}
      />
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#0B4F3A',
    shadowOpacity: 0.18,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 5,
  },
  sheen: {
    position: 'absolute',
    top: -20,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
});
