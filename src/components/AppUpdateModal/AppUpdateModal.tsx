import React, { useState, useMemo, useEffect } from 'react';
import { Linking } from 'react-native';
import { useIntl } from 'react-intl';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../context/ThemeContext';
import { useAppUpdate, UpdateType, setAppUpdateModalOpen } from '../../hooks/useAppUpdate';
import { BaseDialog } from '../BaseDialog/BaseDialog';
import { createStyles } from './AppUpdateModal.styles';

export function AppUpdateModal(): React.JSX.Element {
  const intl = useIntl();
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { updateType, updateUrl, isLoading } = useAppUpdate();
  const [dismissedType, setDismissedType] = useState<UpdateType | null>(null);

  const shouldHideModal =
    isLoading || updateType === 'none' || (updateType === 'soft' && dismissedType === 'soft');
  const isVisible = !shouldHideModal;

  useEffect(() => {
    setAppUpdateModalOpen(isVisible);
    return () => {
      setAppUpdateModalOpen(false);
    };
  }, [isVisible]);

  const handleUpdate = () => {
    if (!updateUrl) {
      return;
    }
    Linking.openURL(updateUrl).catch(() => {
      if (updateUrl.startsWith('itms-apps://')) {
        Linking.openURL(updateUrl.replace(/^itms-apps:\/\//, 'https://')).catch(() => {});
      }
    });
  };

  const handleClose = () => {
    if (updateType === 'soft') {
      setDismissedType('soft');
    }
  };

  const messageText =
    updateType === 'force'
      ? intl.formatMessage({ id: 'appUpdate.forceMessage' })
      : intl.formatMessage({ id: 'appUpdate.softMessage' });

  return (
    <BaseDialog
      visible={isVisible}
      onClose={updateType === 'soft' ? handleClose : undefined}
      icon={<Ionicons name="cloud-download" size={32} color={colors.primary} />}
      title={intl.formatMessage({ id: 'appUpdate.title' })}
      message={messageText}
      messageStyle={styles.message}
      primaryButton={{
        text: intl.formatMessage({ id: 'appUpdate.button' }),
        onPress: handleUpdate,
        testID: 'app-update-now-button',
      }}
      testID="app-update-modal"
      closeButtonTestID="app-update-close-button"
    />
  );
}
