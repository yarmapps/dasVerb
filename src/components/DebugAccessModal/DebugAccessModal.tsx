import React, { useState, useMemo, useRef } from 'react';
import { View, Text, TextInput, Keyboard } from 'react-native';
import { useIntl } from 'react-intl';
import { useAppTheme } from '../../context/ThemeContext';
import { soundService } from '../../services/soundService';
import { BaseDialog } from '../BaseDialog/BaseDialog';
import { FormInput } from '../FormInput/FormInput';
import { createStyles } from './DebugAccessModal.styles';

export const DEBUG_ACCESS_CODE = '1655';

export interface DebugAccessModalProps {
  visible: boolean;
  onSuccess: () => void;
  onClose: () => void;
}

export function DebugAccessModal({
  visible,
  onSuccess,
  onClose,
}: DebugAccessModalProps): React.JSX.Element | null {
  const { colors } = useAppTheme();
  const intl = useIntl();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const inputRef = useRef<TextInput>(null);
  const [prevVisible, setPrevVisible] = useState(visible);
  const [code, setCode] = useState('');
  const [hasError, setHasError] = useState(false);

  if (visible !== prevVisible) {
    setPrevVisible(visible);
    if (visible) {
      setCode('');
      setHasError(false);
    }
  }

  if (!visible) {
    return null;
  }

  const handleClose = () => {
    Keyboard.dismiss();
    inputRef.current?.blur();
    soundService.playTapSound();
    onClose();
  };

  const handleSubmit = () => {
    const trimmedCode = code.trim();
    if (trimmedCode === DEBUG_ACCESS_CODE) {
      Keyboard.dismiss();
      inputRef.current?.blur();
      soundService.playTapSound();
      onClose();
      onSuccess();
    } else {
      soundService.playIncorrectSound();
      setHasError(true);
    }
  };

  return (
    <BaseDialog
      visible={visible}
      onClose={handleClose}
      title={intl.formatMessage({ id: 'debugAccessModal.title' })}
      message={intl.formatMessage({ id: 'debugAccessModal.message' })}
      testID="debug-access-modal"
      primaryButton={{
        text: intl.formatMessage({ id: 'debugAccessModal.confirm' }),
        onPress: handleSubmit,
        disabled: code.trim().length === 0,
        testID: 'debug-access-submit-button',
      }}
    >
      <View style={styles.contentContainer}>
        <FormInput
          ref={inputRef}
          value={code}
          onChangeText={text => {
            setCode(text);
            if (hasError) {
              setHasError(false);
            }
          }}
          placeholder={intl.formatMessage({ id: 'debugAccessModal.placeholder' })}
          keyboardType="number-pad"
          secureTextEntry={true}
          maxLength={10}
          autoFocus={true}
          error={hasError}
          testID="debug-access-code-input"
          returnKeyType="done"
          onSubmitEditing={handleSubmit}
        />
        {hasError ? (
          <Text style={styles.errorText} testID="debug-access-error-text">
            {intl.formatMessage({ id: 'debugAccessModal.invalidCode' })}
          </Text>
        ) : null}
      </View>
    </BaseDialog>
  );
}
