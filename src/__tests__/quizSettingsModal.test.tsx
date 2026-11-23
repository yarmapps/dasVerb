import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { IntlProvider } from 'react-intl';
import { QuizSettingsModal } from '../components/QuizSettingsModal/QuizSettingsModal';
import { QuizSettingsOnboardingOverlay } from '../components/QuizSettingsOnboardingOverlay/QuizSettingsOnboardingOverlay';
import { ThemeProvider } from '../context/ThemeContext';
import { getMessages } from '../services/intlService';
import { getSettings, updateSettings, resetAllSettings } from '../services/settingsService';

const messages = getMessages('ru');

function TestWrapper({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <IntlProvider locale="ru" messages={messages}>
        {children}
      </IntlProvider>
    </ThemeProvider>
  );
}

describe('QuizSettingsModal', () => {
  it('should render modal content when visible is true', () => {
    const handleClose = jest.fn();
    const handleToggleSpeak = jest.fn();

    const handleToggleVoice = jest.fn();
    const handleChangeInputMode = jest.fn();
    const handleRequirePremium = jest.fn();

    const { getByText, getByTestId } = render(
      <TestWrapper>
        <QuizSettingsModal
          visible={true}
          onClose={handleClose}
          speakOnCorrectAnswer={true}
          onToggleSpeakOnCorrectAnswer={handleToggleSpeak}
          ttsVoiceGender="female"
          onChangeVoiceGender={handleToggleVoice}
          quizInputMode="choice"
          isPremium={true}
          onChangeInputMode={handleChangeInputMode}
          onRequirePremium={handleRequirePremium}
        />
      </TestWrapper>,
    );

    expect(getByText('Настройки теста')).toBeTruthy();
    expect(getByText('Произношение правильного ответа')).toBeTruthy();
    expect(getByText('Голос')).toBeTruthy();
    expect(getByText('Женский')).toBeTruthy();
    expect(getByText('Мужской')).toBeTruthy();
    expect(getByText('Режим ответов')).toBeTruthy();
    expect(getByTestId('quiz-input-mode-choice-btn')).toBeTruthy();
    expect(getByTestId('quiz-input-mode-type-in-btn')).toBeTruthy();
  });

  it('should trigger onToggleSpeakOnCorrectAnswer on switch toggle', () => {
    const handleClose = jest.fn();
    const handleToggleSpeak = jest.fn();
    const handleToggleTranslation = jest.fn();
    const handleToggleVoice = jest.fn();
    const handleChangeInputMode = jest.fn();
    const handleRequirePremium = jest.fn();

    const { getByTestId, getByText } = render(
      <TestWrapper>
        <QuizSettingsModal
          visible={true}
          onClose={handleClose}
          speakOnCorrectAnswer={true}
          onToggleSpeakOnCorrectAnswer={handleToggleSpeak}
          speakTranslationOnQuestion={false}
          onToggleSpeakTranslationOnQuestion={handleToggleTranslation}
          ttsVoiceGender="female"
          onChangeVoiceGender={handleToggleVoice}
          quizInputMode="choice"
          isPremium={true}
          onChangeInputMode={handleChangeInputMode}
          onRequirePremium={handleRequirePremium}
        />
      </TestWrapper>,
    );

    expect(getByText('Озвучивать перевод')).toBeTruthy();

    const switchComponent = getByTestId('speak-switch');
    fireEvent(switchComponent, 'valueChange', false);
    expect(handleToggleSpeak).toHaveBeenCalledWith(false);

    const translationSwitch = getByTestId('speak-translation-switch');
    fireEvent(translationSwitch, 'valueChange', true);
    expect(handleToggleTranslation).toHaveBeenCalledWith(true);

    const closeBtn = getByTestId('quiz-settings-close-btn');
    fireEvent.press(closeBtn);
    expect(handleClose).toHaveBeenCalled();
  });

  it('should trigger onChangeVoiceGender when voice segment button is pressed', () => {
    const handleClose = jest.fn();
    const handleToggleSpeak = jest.fn();
    const handleToggleVoice = jest.fn();
    const handleChangeInputMode = jest.fn();
    const handleRequirePremium = jest.fn();

    const { getByTestId } = render(
      <TestWrapper>
        <QuizSettingsModal
          visible={true}
          onClose={handleClose}
          speakOnCorrectAnswer={true}
          onToggleSpeakOnCorrectAnswer={handleToggleSpeak}
          ttsVoiceGender="female"
          onChangeVoiceGender={handleToggleVoice}
          quizInputMode="choice"
          isPremium={true}
          onChangeInputMode={handleChangeInputMode}
          onRequirePremium={handleRequirePremium}
        />
      </TestWrapper>,
    );

    const maleBtn = getByTestId('voice-gender-male-btn');
    fireEvent.press(maleBtn);
    expect(handleToggleVoice).toHaveBeenCalledWith('male');
  });

  it('should trigger onChangeInputMode when premium user selects type_in', () => {
    const handleClose = jest.fn();
    const handleToggleSpeak = jest.fn();
    const handleToggleVoice = jest.fn();
    const handleChangeInputMode = jest.fn();
    const handleRequirePremium = jest.fn();

    const { getByTestId } = render(
      <TestWrapper>
        <QuizSettingsModal
          visible={true}
          onClose={handleClose}
          speakOnCorrectAnswer={true}
          onToggleSpeakOnCorrectAnswer={handleToggleSpeak}
          ttsVoiceGender="female"
          onChangeVoiceGender={handleToggleVoice}
          quizInputMode="choice"
          isPremium={true}
          onChangeInputMode={handleChangeInputMode}
          onRequirePremium={handleRequirePremium}
        />
      </TestWrapper>,
    );

    const typeInBtn = getByTestId('quiz-input-mode-type-in-btn');
    fireEvent.press(typeInBtn);
    expect(handleChangeInputMode).toHaveBeenCalledWith('type_in');
  });

  it('should switch mode freely for all users without premium restriction', () => {
    const handleClose = jest.fn();
    const handleToggleSpeak = jest.fn();
    const handleToggleVoice = jest.fn();
    const handleChangeInputMode = jest.fn();

    const { getByTestId } = render(
      <TestWrapper>
        <QuizSettingsModal
          visible={true}
          onClose={handleClose}
          speakOnCorrectAnswer={true}
          onToggleSpeakOnCorrectAnswer={handleToggleSpeak}
          ttsVoiceGender="female"
          onChangeVoiceGender={handleToggleVoice}
          quizInputMode="choice"
          onChangeInputMode={handleChangeInputMode}
        />
      </TestWrapper>,
    );

    const typeInBtn = getByTestId('quiz-input-mode-type-in-btn');
    fireEvent.press(typeInBtn);
    expect(handleChangeInputMode).toHaveBeenCalledWith('type_in');
  });
});

describe('QuizSettingsOnboardingOverlay', () => {
  beforeEach(() => {
    resetAllSettings();
  });

  it('should render onboarding tooltip and trigger onDismiss when dismiss button is pressed', () => {
    const handleDismiss = jest.fn();

    const { getByTestId, getByText } = render(
      <TestWrapper>
        <QuizSettingsOnboardingOverlay
          visible={true}
          spotlightRect={{ x: 300, y: 120, width: 34, height: 34 }}
          onDismiss={handleDismiss}
        />
      </TestWrapper>,
    );

    expect(getByTestId('quiz-settings-onboarding-overlay')).toBeTruthy();
    expect(getByText(/Используйте настройки квиза/)).toBeTruthy();
    expect(getByText(/параметры озвучки/)).toBeTruthy();
    expect(getByText('keyboard')).toBeTruthy();
    expect(getByText('venus-mars')).toBeTruthy();

    fireEvent.press(getByTestId('quiz-settings-onboarding-dismiss-btn'));
    expect(handleDismiss).toHaveBeenCalledTimes(1);
  });

  it('should persist hasSeenQuizSettingsOnboarding until resetAllSettings is called', () => {
    expect(getSettings().hasSeenQuizSettingsOnboarding).toBe(false);

    updateSettings({ hasSeenQuizSettingsOnboarding: true });
    expect(getSettings().hasSeenQuizSettingsOnboarding).toBe(true);

    resetAllSettings();
    expect(getSettings().hasSeenQuizSettingsOnboarding).toBe(false);
  });
});
