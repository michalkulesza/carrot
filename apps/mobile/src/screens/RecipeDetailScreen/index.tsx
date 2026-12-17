import { errorMessage } from '@carrot/shared/api/errorMessage'
import { MAX_SERVINGS, MIN_SERVINGS } from "@carrot/shared/utils/servings";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActionSheetIOS, ActivityIndicator, Alert, Platform, Share, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useLocalSearchParams, useRouter } from "expo-router";
import { useApiClient } from "@carrot/shared/api/context";
import { getConflictInfo } from "@carrot/shared/api/errors";
import { useDismissRecipeIssue, useRecipes } from "@carrot/shared/hooks/useRecipes";
import { usePreferences, useRecipeServingPreference } from "@carrot/shared/hooks/usePreferences";
import type { RecipeIssueCode, RecipeOut } from "@carrot/shared/types";
import { unionAllergens } from "@carrot/shared/utils/unionAllergens";
import { getFullDeleteLabel } from '@carrot/shared/utils/recipeDeleteLabels'
import { useAuth } from "../../context/AuthContext";
import { useAfterTransition } from "../../hooks/useAfterTransition";
import { useRecentActivityWriters } from "../../hooks/useRecentActivity";
import { useHousehold } from "../../context/HouseholdContext";
import type { AddToMealPlanSheetHandle } from "../../components/AddToMealPlanSheet";
import { styles } from "./styles";
import { useDisplayPrefs } from "./useDisplayPrefs";
import { useEditDraft } from "./useEditDraft";
import { showRecipeLockedAlert } from "./useRecipeEditLock";
import {
  useRecipeDetailHeader,
  TOGGLE_HOUSEHOLD_PREFIX,
  TOGGLE_ORIGINAL_UNITS,
} from "./useRecipeDetailHeader";
import { RECIPES_STALE_TIME_MS } from "./helpers";
import RecipePage from "./RecipePage";
import { useRecipePageScroll } from "./useRecipePageScroll";
import { parseIndexParam } from "../../lib/parseIndexParam";
import { clearShowOriginalUnits, toggleShowOriginalUnits, useShowOriginalUnits } from "../../lib/originalUnitsOverride";
import type { StepFocusTarget } from "./useScrollToStep";
import { createMobilePublicShare } from '../../api/client'

const showPublicShareSheet = async (title: string, url: string): Promise<void> => {
  if (Platform.OS !== 'ios') {
    await Share.share({ title, url, message: url });
    return;
  }

  await new Promise<void>((resolve, reject) => {
    ActionSheetIOS.showShareActionSheetWithOptions(
      { subject: title, url },
      reject,
      () => resolve(),
    );
  });
}

const NO_HOUSEHOLD_IDS: string[] = []

const RecipeDetailScreen = () => {
  const {
    id: recipeId,
    edit: autoEditParam,
    cookMode: cookModeParam,
    componentIndex: componentIndexParam,
    stepIndex: stepIndexParam,
    navAt: navAtParam,
  } = useLocalSearchParams<{
    id: string;
    edit?: string;
    cookMode?: string;
    componentIndex?: string;
    stepIndex?: string;
    navAt?: string;
  }>();
  const navigation = useNavigation();
  const router = useRouter();
  const { t } = useTranslation();
  const api = useApiClient();
  const {
    recipes,
    isLoading,
    isFetching,
    refetch,
    error,
    toggleFavourite,
    remove,
    setHouseholds,
    removeFromHousehold,
  } = useRecipes(true, RECIPES_STALE_TIME_MS);
  const { preferences } = usePreferences();
  const unitSetting = preferences?.unit_system ?? "metric";
  const showOriginalUnits = useShowOriginalUnits(recipeId);
  const { households, activeHouseholdId, activeHousehold } = useHousehold();
  const { user } = useAuth();
  const [heroImageErrored, setHeroImageErrored] = useState(false);
  const insets = useSafeAreaInsets();
  const mealPlanSheetRef = useRef<AddToMealPlanSheetHandle>(null);
  const publicSharePendingRef = useRef(false);
  const deletePendingRef = useRef(false);
  const deletePromptOpenRef = useRef(false);
  const deletedByMeRef = useRef(false);
  const recipeSeenRef = useRef(false);
  const recipeRemovedAlertShownRef = useRef(false);
  const [missingRefetched, setMissingRefetched] = useState(false);

  const { setLastViewed } = useRecentActivityWriters();

  const displayPrefs = useDisplayPrefs();
  const contentReady = useAfterTransition();

  const recipe: RecipeOut | undefined = useMemo(
    () => recipes.find((r) => r.id === recipeId),
    [recipes, recipeId],
  );
  const hasSteps = recipe?.components.some((component) => component.steps.length > 0) ?? false
  const focusTarget = useMemo<StepFocusTarget | null>(() => {
    if (cookModeParam === '1') return null

    const componentIndex = parseIndexParam(componentIndexParam)
    const stepIndex = parseIndexParam(stepIndexParam)
    if (componentIndex === null || stepIndex === null) return null

    return { componentIndex, stepIndex, key: `${componentIndex}|${stepIndex}|${navAtParam}` }
  }, [cookModeParam, componentIndexParam, stepIndexParam, navAtParam])
  const forwardedCookKeyRef = useRef<string | null>(null)

  useEffect(() => {
    if (cookModeParam !== '1' || !hasSteps) return

    const forwardKey = `${componentIndexParam}|${stepIndexParam}|${navAtParam}`
    if (forwardedCookKeyRef.current === forwardKey) return

    forwardedCookKeyRef.current = forwardKey
    router.push({
      pathname: '/recipe/[id]/cook',
      params: { id: recipeId, componentIndex: componentIndexParam, stepIndex: stepIndexParam, navAt: navAtParam },
    })
  }, [cookModeParam, hasSteps, componentIndexParam, stepIndexParam, navAtParam, recipeId, router])
  const handleRecipeRemoved = useCallback(() => {
    if (recipeRemovedAlertShownRef.current) return
    recipeRemovedAlertShownRef.current = true
    Alert.alert(t('recipes.recipeRemovedTitle'), t('recipes.recipeRemovedMessage'))
    navigation.goBack()
  }, [navigation, t])

  const recipeFound = recipe !== undefined
  useEffect(() => {
    if (!recipeFound || !contentReady) return

    void setLastViewed(recipeId)
  }, [contentReady, recipeFound, recipeId, setLastViewed])

  useEffect(() => {
    if (recipe) {
      recipeSeenRef.current = true
      return
    }
    if (isLoading || error) return

    // Never seen on this screen (e.g. opened from a notification for a just-imported recipe): the cache may be stale.
    // Refetch once and only redirect once that settles with the recipe still missing.
    if (!recipeSeenRef.current) {
      if (isFetching) return
      if (!missingRefetched) {
        setMissingRefetched(true)
        void refetch()
        return
      }
    }

    const removedByOthers = recipeSeenRef.current && !deletedByMeRef.current
    if (removedByOthers) handleRecipeRemoved()
    else router.replace('/(tabs)/home')
  }, [error, isLoading, isFetching, missingRefetched, refetch, recipe, router, handleRecipeRemoved])
  const { selectedServings, setServings } = useRecipeServingPreference(
    recipe?.id,
    recipe?.servings ?? null,
    () => Alert.alert(t('common.somethingWentWrong')),
  );

  const handleEditSaveSuccess = useCallback((updated: RecipeOut) => {
    if (updated.servings !== null) setServings(updated.servings);
  }, [setServings]);

  const pageScroll = useRecipePageScroll(insets.top);

  const editDraft = useEditDraft({
    recipe,
    recipeId,
    autoEditParam,
    api,
    t,
    onSaveSuccess: handleEditSaveSuccess,
    onRecipeRemoved: handleRecipeRemoved,
    runTransition: pageScroll.transition.switchMode,
  });

  useEffect(() => () => clearShowOriginalUnits(recipeId), [recipeId]);

  const handleOpenMealPlanSheet = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    mealPlanSheetRef.current?.present();
  }, []);

  const handleToggleFavourite = useCallback(() => {
    if (!recipe || toggleFavourite.isPending) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    toggleFavourite.mutate(recipe.id);
  }, [recipe, toggleFavourite]);

  const handleDeleteEverywhere = useCallback(() => {
    if (!recipe || deletePendingRef.current) return
    deletePendingRef.current = true
    deletedByMeRef.current = true
    void remove.mutateAsync(recipe.id)
      .then(() => navigation.goBack())
      .catch((error: unknown) => {
        deletedByMeRef.current = false
        const conflict = getConflictInfo(error)
        if (conflict?.code === 'recipe_locked') {
          showRecipeLockedAlert(t, conflict)
          return
        }
        Alert.alert(t('common.somethingWentWrong'), t('recipes.failedToDelete'))
      })
      .finally(() => {
        deletePendingRef.current = false
        deletePromptOpenRef.current = false
      })
  }, [navigation, recipe, remove, t])

  const handleRemoveFromHousehold = useCallback(() => {
    if (!recipe || !activeHouseholdId || deletePendingRef.current) return
    deletePendingRef.current = true
    deletedByMeRef.current = true
    void removeFromHousehold.mutateAsync({ id: recipe.id, householdId: activeHouseholdId })
      .then(() => navigation.goBack())
      .catch(() => {
        deletedByMeRef.current = false
        Alert.alert(t('common.somethingWentWrong'), t('recipes.failedToDelete'))
      })
      .finally(() => {
        deletePendingRef.current = false
        deletePromptOpenRef.current = false
      })
  }, [navigation, recipe, activeHouseholdId, removeFromHousehold, t])

  const handleCloseDeletePrompt = useCallback(() => {
    deletePromptOpenRef.current = false
  }, [])

  const handleDeleteRecipe = useCallback(() => {
    if (!recipe || deletePendingRef.current || deletePromptOpenRef.current) return
    deletePromptOpenRef.current = true
    const isAuthor = recipe.author_id === user?.id
    const linkedToActiveHousehold =
      !!activeHouseholdId && recipe.household_ids.includes(activeHouseholdId)

    const buttons: Parameters<typeof Alert.alert>[2] = [
      {
        text: t('common.cancel'),
        style: 'cancel',
        onPress: handleCloseDeletePrompt,
      },
    ]
    if (linkedToActiveHousehold && activeHousehold) {
      buttons.push({
        text: t('recipes.deleteFromHousehold', { name: activeHousehold.name }),
        style: 'destructive',
        onPress: handleRemoveFromHousehold,
      })
    }
    if (isAuthor) {
      buttons.push({
        text: getFullDeleteLabel(t, linkedToActiveHousehold ? activeHousehold?.name : null),
        style: 'destructive',
        onPress: handleDeleteEverywhere,
      })
    }

    Alert.alert(
      t('recipes.deleteTitle'),
      t('recipes.deleteConfirm', { title: recipe.title }),
      buttons,
      { onDismiss: handleCloseDeletePrompt },
    )
  }, [recipe, user, activeHouseholdId, activeHousehold, handleRemoveFromHousehold, handleDeleteEverywhere, handleCloseDeletePrompt, t])

  const handleOpenCookMode = useCallback(() => {
    if (!hasSteps) return
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
    router.push({ pathname: '/recipe/[id]/cook', params: { id: recipeId } })
  }, [hasSteps, recipeId, router])

  const handleDecreaseServings = useCallback(() => {
    if (selectedServings !== null) setServings(Math.max(MIN_SERVINGS, selectedServings - 1));
    void Haptics.selectionAsync();
  }, [selectedServings, setServings]);

  const handleIncreaseServings = useCallback(() => {
    if (selectedServings !== null) setServings(Math.min(MAX_SERVINGS, selectedServings + 1));
    void Haptics.selectionAsync();
  }, [selectedServings, setServings]);

  const handleSharePublicly = useCallback(async () => {
    if (!recipe || publicSharePendingRef.current) return;
    publicSharePendingRef.current = true;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const share = await createMobilePublicShare(recipe.id);

      await showPublicShareSheet(recipe.title, share.url);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert(t('common.somethingWentWrong'), errorMessage(error, t, 'publicShare.createError'));
    } finally {
      publicSharePendingRef.current = false;
    }
  }, [recipe, t]);

  const startPublicShare = useCallback(() => {
    void handleSharePublicly();
  }, [handleSharePublicly]);

  const handlePressRecipeAction = useCallback(
    ({ nativeEvent }: { nativeEvent: { event: string } }) => {
      if (nativeEvent.event === TOGGLE_ORIGINAL_UNITS) {
        toggleShowOriginalUnits(recipeId);
        return;
      }
      if (!recipe) return;
      if (!nativeEvent.event.startsWith(TOGGLE_HOUSEHOLD_PREFIX)) return;
      const householdId = nativeEvent.event.slice(TOGGLE_HOUSEHOLD_PREFIX.length);
      const householdIds = recipe.household_ids.includes(householdId)
        ? recipe.household_ids.filter((id) => id !== householdId)
        : [...recipe.household_ids, householdId];
      setHouseholds.mutate(
        { id: recipe.id, householdIds },
        {
          onError: (err) =>
            Alert.alert(
              t("common.somethingWentWrong"),
              errorMessage(err, t, 'addRecipe.failedToAdd'),
            ),
        },
      );
    },
    [recipe, recipeId, setHouseholds, t],
  );

  const activeAllergens = useMemo(
    () => unionAllergens(activeHousehold?.allergens, preferences?.personal_allergens),
    [activeHousehold?.allergens, preferences?.personal_allergens],
  );

  const { mutateAsync: dismissIssueAsync } = useDismissRecipeIssue();
  const handleDismissIssue = useCallback(
    (issueCode: RecipeIssueCode) =>
      dismissIssueAsync({ id: recipeId, issueCode }).then(() => undefined),
    [dismissIssueAsync, recipeId],
  );

  useRecipeDetailHeader({
    navigation,
    editing: editDraft.editing,
    recipeHouseholdIds: recipe?.household_ids ?? NO_HOUSEHOLD_IDS,
    handleEdit: editDraft.handleEdit,
    editPending: editDraft.editPending,
    handleCancelEdit: editDraft.handleCancelEdit,
    handleSaveEdit: editDraft.handleSaveEdit,
    editDirty: editDraft.isDirty,
    editHasInvalidQty: editDraft.hasInvalidQty,
    editSaving: editDraft.saving,
    transitioning: pageScroll.transition.transitioning,
    handleOpenMealPlanSheet,
    households,
    handlePressRecipeAction,
    handleSharePublicly: startPublicShare,
    unitSetting,
    showOriginalUnits,
  });

  const awaitingMissingRecipe = !recipe && !recipeSeenRef.current && !error && (isFetching || !missingRefetched);

  if (isLoading || awaitingMissingRecipe) {
    return (
      <View style={styles.center}>
        <ActivityIndicator
          size="large"
          accessibilityLabel={t("common.loading")}
        />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{errorMessage(error, t, 'common.somethingWentWrong')}</Text>
      </View>
    );
  }

  if (!recipe) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{t("recipes.noResults")}</Text>
      </View>
    );
  }

  const canDeleteRecipe =
    recipe.author_id === user?.id || (!!activeHouseholdId && recipe.household_ids.includes(activeHouseholdId))

  return (
    <RecipePage
      recipe={recipe}
      editDraft={editDraft}
      scroll={pageScroll}
      activeAllergens={activeAllergens}
      selectedServings={selectedServings}
      unitSetting={unitSetting}
      showOriginalUnits={showOriginalUnits}
      fontSizeIndex={displayPrefs.fontSizeIndex}
      keepScreenOn={displayPrefs.keepScreenOn}
      insets={insets}
      heroImageErrored={heroImageErrored}
      setHeroImageErrored={setHeroImageErrored}
      handleToggleKeepScreenOn={displayPrefs.handleToggleKeepScreenOn}
      handleFontSizeChange={displayPrefs.handleFontSizeChange}
      handleToggleFavourite={handleToggleFavourite}
      handleDecreaseServings={handleDecreaseServings}
      handleIncreaseServings={handleIncreaseServings}
      onOpenCookMode={handleOpenCookMode}
      onDismissIssue={handleDismissIssue}
      onDeleteRecipe={handleDeleteRecipe}
      canDeleteRecipe={canDeleteRecipe}
      mealPlanSheetRef={mealPlanSheetRef}
      onRecipeRemoved={handleRecipeRemoved}
      contentReady={contentReady}
      focusTarget={focusTarget}
    />
  );
};

export default RecipeDetailScreen;
