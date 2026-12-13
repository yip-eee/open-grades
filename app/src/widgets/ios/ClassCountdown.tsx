// iOS Live Activity: class countdown on the Lock Screen and in the Dynamic Island.
// The timers are SwiftUI timer texts, so they tick without updates. The app updates the activity at
// each bell when it runs (background refresh, foreground, nudge push); if a bell passes before an
// update arrives, the activity goes stale and shows the next class instead.
import { HStack, Image, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  activityBackgroundTint,
  font,
  foregroundStyle,
  frame,
  labelsHidden,
  lineLimit,
  monospacedDigit,
  multilineTextAlignment,
  padding,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity, type LiveActivityEnvironment } from 'expo-widgets';
import type { CountdownProps } from '../model';

const ClassCountdown = (props: CountdownProps, env: LiveActivityEnvironment) => {
  'widget';
  const muted = '#A1A1AA';
  // Always drawn on black, so use the accent lifted for dark backgrounds.
  const accent = props.accentDark || props.accent;
  // Stale = the bell rang and no update came yet. Move on to the next class if there is one.
  const moved = env.isStale && props.mode === 'class' && props.nextTitle !== '';
  const title = moved ? props.nextTitle : props.title;
  const room = moved ? props.nextRoom : props.room;
  const label = moved ? `starts ${props.nextLabel}` : props.endLabel;
  const heading = moved || props.mode === 'passing' ? 'UP NEXT' : props.period ? `PERIOD ${props.period}` : 'NOW';
  const range = { lower: new Date(props.startMs), upper: new Date(props.endMs) };
  const showTimer = !env.isStale;

  return {
    banner: (
      <VStack alignment="leading" spacing={8} modifiers={[padding({ all: 16 }), activityBackgroundTint('#111317')]}>
        <HStack spacing={8}>
          <VStack alignment="leading" spacing={2}>
            <Text modifiers={[font({ textStyle: 'caption2', weight: 'bold' }), foregroundStyle(accent)]}>{heading}</Text>
            <Text modifiers={[font({ textStyle: 'headline' }), foregroundStyle('white'), lineLimit(1)]}>{title}</Text>
            <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(muted)]}>{room ? `Room ${room} · ${label}` : label}</Text>
          </VStack>
          <Spacer />
          {showTimer ? (
            <Text
              timerInterval={range}
              countsDown
              modifiers={[
                font({ size: 34, weight: 'semibold', design: 'rounded' }),
                monospacedDigit(),
                foregroundStyle('white'),
                multilineTextAlignment('trailing'),
                frame({ maxWidth: 120, alignment: 'trailing' }),
              ]}>
              {''}
            </Text>
          ) : (
            <Image systemName="bell.fill" size={22} color={accent} />
          )}
        </HStack>
        {showTimer ? <ProgressView timerInterval={range} countsDown modifiers={[tint(accent), labelsHidden()]}>{null}</ProgressView> : null}
        {props.nextTitle && !moved ? (
          <HStack>
            <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(muted), lineLimit(1)]}>{`Next: ${props.nextTitle}`}</Text>
            <Spacer />
            <Text modifiers={[font({ textStyle: 'caption' }), monospacedDigit(), foregroundStyle(muted)]}>{props.nextLabel}</Text>
          </HStack>
        ) : null}
      </VStack>
    ),
    compactLeading: (
      <HStack spacing={4}>
        <Image systemName={props.mode === 'class' ? 'book.closed.fill' : 'figure.walk'} size={13} color={accent} />
        <Text modifiers={[font({ textStyle: 'caption', weight: 'semibold' }), lineLimit(1), frame({ maxWidth: 70 })]}>{title}</Text>
      </HStack>
    ),
    compactTrailing: showTimer ? (
      <Text timerInterval={range} countsDown modifiers={[font({ textStyle: 'caption', weight: 'semibold' }), monospacedDigit(), frame({ maxWidth: 46 }), foregroundStyle(accent)]}>
        {''}
      </Text>
    ) : (
      <Image systemName="bell.fill" size={12} color={accent} />
    ),
    minimal: showTimer ? (
      <ProgressView timerInterval={range} countsDown modifiers={[tint(accent), labelsHidden()]}>{null}</ProgressView>
    ) : (
      <Image systemName="bell.fill" size={12} color={accent} />
    ),
    expandedLeading: (
      <VStack alignment="leading" spacing={2} modifiers={[padding({ leading: 8, top: 2 })]}>
        <Text modifiers={[font({ textStyle: 'caption2', weight: 'bold' }), foregroundStyle(accent)]}>{heading}</Text>
        <Text modifiers={[font({ textStyle: 'headline' }), lineLimit(1)]}>{title}</Text>
        {room ? <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(muted)]}>{`Room ${room}`}</Text> : null}
      </VStack>
    ),
    expandedTrailing: showTimer ? (
      <Text timerInterval={range} countsDown modifiers={[font({ size: 28, weight: 'semibold', design: 'rounded' }), monospacedDigit(), frame({ maxWidth: 110, alignment: 'trailing' })]}>
        {''}
      </Text>
    ) : (
      <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(muted)]}>{label}</Text>
    ),
    expandedBottom: (
      <VStack spacing={6} modifiers={[padding({ horizontal: 10 })]}>
        {showTimer ? <ProgressView timerInterval={range} countsDown modifiers={[tint(accent), labelsHidden()]}>{null}</ProgressView> : null}
        <HStack>
          <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(muted)]}>{`Class ${props.dayIndex} of ${props.dayTotal}`}</Text>
          <Spacer />
          {props.nextTitle && !moved ? (
            <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(muted), lineLimit(1)]}>{`Next ${props.nextTitle} · ${props.nextLabel}`}</Text>
          ) : null}
        </HStack>
      </VStack>
    ),
  };
};

export default createLiveActivity<CountdownProps>('ClassCountdown', ClassCountdown);
