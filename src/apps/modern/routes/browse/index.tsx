import { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';
import { CollectionType } from '@jellyfin/sdk/lib/generated-client/models/collection-type';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import FormControl from '@mui/material/FormControl';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Select, { type SelectChangeEvent } from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import Shuffle from '@mui/icons-material/Shuffle';
import ViewModule from '@mui/icons-material/ViewModule';
import ViewStream from '@mui/icons-material/ViewStream';
import React, { type FC, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { getBrowseModes } from 'apps/modern/features/libraries/constants/browseModes';
import { getDecadeStyle, getRatingStyle, toTitleCase } from 'apps/modern/features/libraries/constants/pickTiles';
import { getShowcaseCategories, type ShowcaseCategory } from 'apps/modern/features/libraries/constants/showcaseCategories';
import { getStudioIcon } from 'apps/modern/features/libraries/constants/studioIcons';
import TagRibbonsSection from 'apps/modern/features/libraries/components/TagRibbonsSection';
import { LibraryRoutes } from 'apps/modern/features/libraries/constants/libraryRoutes';
import Page from 'components/Page';
import { useGetQueryFiltersLegacy, useGetStudios } from 'hooks/useFetchItems';
import { useApi } from 'hooks/useApi';
import { useItem } from 'hooks/useItem';
import globalize from 'lib/globalize';
import { BrowseMode, type BrowseModeDefinition } from 'types/browseMode';

const DECADE_LENGTH = 10;

/** Item kinds whose production years decide which decades are worth offering. */
const ITEM_KIND_BY_COLLECTION_TYPE: Partial<Record<CollectionType, BaseItemKind>> = {
    [CollectionType.Movies]: BaseItemKind.Movie,
    [CollectionType.Tvshows]: BaseItemKind.Series
};

interface TileProps {
    label: string;
    subtitle?: string;
    Icon?: BrowseModeDefinition['Icon'];
    iconColor?: string;
    imageUrl?: string;
    large?: boolean;
    onClick: () => void;
}

const Tile: FC<TileProps> = ({ label, subtitle, Icon, iconColor, imageUrl, large, onClick }) => (
    <ButtonBase
        onClick={onClick}
        focusRipple
        className='card'
        sx={{
            flexDirection: 'column',
            gap: large ? 2 : 1,
            justifyContent: 'center',
            width: '100%',
            aspectRatio: '16 / 9',
            padding: large ? 3 : 2,
            borderRadius: 1,
            backgroundColor: 'action.hover',
            transition: 'background-color 120ms ease, transform 120ms ease',
            position: 'relative',
            overflow: 'hidden',
            '&:hover, &:focus-visible': {
                backgroundColor: 'action.selected',
                transform: 'scale(1.03)'
            }
        }}
    >
        {imageUrl ? (
            <Box
                component='img'
                src={imageUrl}
                alt={label}
                sx={{
                    width: large ? '5rem' : '2.5rem',
                    height: large ? '5rem' : '2.5rem',
                    objectFit: 'contain'
                }}
            />
        ) : Icon ? (
            <Icon sx={{ fontSize: large ? '5rem' : '2.5rem', color: iconColor }} />
        ) : null}
        <Typography variant={large ? 'h6' : 'subtitle1'} sx={{ textAlign: 'center', lineHeight: 1.2 }}>
            {label}
        </Typography>
        {subtitle ? (
            <Typography variant='caption' sx={{ textAlign: 'center', opacity: 0.7, lineHeight: 1.2 }}>
                {subtitle}
            </Typography>
        ) : null}
    </ButtonBase>
);

const BrowseModeTile: FC<{
    definition: BrowseModeDefinition;
    onSelect: (definition: BrowseModeDefinition) => void;
}> = ({ definition, onSelect }) => {
    const onClick = useCallback(() => onSelect(definition), [onSelect, definition]);

    return (
        <Tile
            label={globalize.translate(definition.label)}
            subtitle={definition.subtitle ? globalize.translate(definition.subtitle) : undefined}
            Icon={definition.Icon}
            iconColor={definition.iconColor}
            onClick={onClick}
        />
    );
};

const PickTile: FC<{
    label: string;
    value: string;
    Icon?: BrowseModeDefinition['Icon'];
    iconColor?: string;
    imageUrl?: string;
    large?: boolean;
    onSelect: (value: string) => void;
}> = ({ label, value, Icon, iconColor, imageUrl, large, onSelect }) => {
    const onClick = useCallback(() => onSelect(value), [onSelect, value]);

    return <Tile label={label} Icon={Icon} iconColor={iconColor} imageUrl={imageUrl} large={large} onClick={onClick} />;
};

const TileGrid: FC<{ children: React.ReactNode; large?: boolean }> = ({ children, large }) => (
    <Box
        sx={{
            display: 'grid',
            gridTemplateColumns: `repeat(auto-fill, minmax(${large ? '360px' : '180px'}, 1fr))`,
            gap: 2
        }}
    >
        {children}
    </Box>
);

const Browse: FC = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const [activePicker, setActivePicker] = useState<BrowseModeDefinition | null>(null);

    // Grid vs. ribbon view toggle, persisted across visits.
    const [pickerView, setPickerView] = useState<'grid' | 'ribbons'>(
        () => (localStorage.getItem('browsePickerView') as 'grid' | 'ribbons') ?? 'ribbons'
    );

    // Tag sort order for tag-based pickers.
    type TagSort = 'random' | 'az' | 'za' | 'most' | 'fewest';
    const [tagSort, setTagSort] = useState<TagSort>(
        () => (localStorage.getItem('browseTagSort') as TagSort) ?? 'random'
    );

    // Per-tag item counts (fetched lazily when sorting by count).
    const [tagCounts, setTagCounts] = useState<Record<string, number>>({});
    // Per-studio item counts (fetched lazily for Studios picker).
    const [studioCounts, setStudioCounts] = useState<Record<string, number>>({});
    const { __legacyApiClient__ } = useApi();

    // Infinite scroll — grow the visible slice as the sentinel scrolls into view.
    // Ribbons are heavier (each loads 25 items) so use a smaller batch.
    const DISPLAY_BATCH = pickerView === 'ribbons' ? 5 : 24;
    const [displayCount, setDisplayCount] = useState(DISPLAY_BATCH);
    const sentinelRef = useRef<HTMLDivElement>(null);

    // Reset the visible slice whenever the active picker or view mode changes.
    useEffect(() => {
        setDisplayCount(DISPLAY_BATCH);
    }, [activePicker, DISPLAY_BATCH]);

    const libraryId = searchParams.get('topParentId');
    const collectionType = searchParams.get('collectionType') as CollectionType | null;

    const { data: library } = useItem(libraryId ?? undefined);
    const browseModes = getBrowseModes(collectionType);

    const libraryPath = useMemo(
        () => LibraryRoutes.find(route => route.type === collectionType)?.path,
        [collectionType]
    );

    const itemKind = collectionType ? ITEM_KIND_BY_COLLECTION_TYPE[collectionType] : undefined;
    const { data: filters } = useGetQueryFiltersLegacy(libraryId, itemKind ? [itemKind] : []);
    const { data: studiosData } = useGetStudios(libraryId ?? '', itemKind ? [itemKind] : []);

    // Fetch per-tag item counts when sorting by count.
    useEffect(() => {
        if ((tagSort !== 'most' && tagSort !== 'fewest') || activePicker?.picker?.filter !== 'Tags' || !libraryId) {
            return;
        }

        const curated = new Set(activePicker?.picker?.tagList?.map(t => t.toLowerCase()) ?? []);
        const available = (filters?.Tags ?? []).filter(tag => curated.has(tag.toLowerCase()));
        if (!available.length) return;

        const BATCH = 8;
        let cancelled = false;
        const counts: Record<string, number> = {};

        const fetchBatch = async (start: number) => {
            const batch = available.slice(start, start + BATCH);
            const results = await Promise.allSettled(
                batch.map(tag => {
                    const url = __legacyApiClient__?.getUrl('Items', {
                        Tags: tag,
                        Limit: 0,
                        Recursive: true,
                        ParentId: libraryId,
                        IncludeItemTypes: itemKind ?? undefined
                    });
                    return url ? __legacyApiClient__?.getJSON(url) : Promise.resolve(null);
                })
            );
            results.forEach((r, i) => {
                if (r.status === 'fulfilled' && r.value?.TotalRecordCount !== undefined) {
                    counts[batch[i]] = r.value.TotalRecordCount;
                }
            });
            if (!cancelled && start + BATCH < available.length) {
                await fetchBatch(start + BATCH);
            }
        };

        fetchBatch(0).then(() => {
            if (!cancelled) setTagCounts(counts);
        });

        return () => { cancelled = true; };
    }, [tagSort, activePicker?.picker?.filter, activePicker?.picker?.tagList, filters?.Tags, libraryId, itemKind, __legacyApiClient__]);

    // Fetch per-studio item counts from the plugin endpoint (cached for 24h server-side).
    useEffect(() => {
        if (activePicker?.picker?.filter !== 'StudioIds' || !libraryId) {
            return;
        }

        let cancelled = false;
        const url = __legacyApiClient__?.getUrl('Discover/StudioCounts', {
            ParentId: libraryId
        });

        if (url) {
            __legacyApiClient__?.getJSON(url).then((data: Record<string, number>) => {
                if (!cancelled) setStudioCounts(data ?? {});
            }).catch(() => {});
        }

        return () => { cancelled = true; };
    }, [activePicker?.picker?.filter, libraryId, __legacyApiClient__]);

    // Incrementing counter forces a fresh random shuffle each click.
    const [shuffleKey, setShuffleKey] = useState(0);
    const handleShuffle = useCallback(() => {
        if (tagSort !== 'random') {
            setTagSort('random');
            localStorage.setItem('browseTagSort', 'random');
        }
        setShuffleKey(k => k + 1);
    }, [tagSort]);

    // Only offer values the library actually has something under. A decade is expanded into the
    // ten years it covers, since that is what the items are actually tagged with.
    const pickOptions = useMemo(() => {
        if (activePicker?.picker?.filter === 'Years') {
            const years = filters?.Years;
            if (!years?.length) {
                return [];
            }

            const startYears = [...new Set(years.map(year => Math.floor(year / DECADE_LENGTH) * DECADE_LENGTH))];
            startYears.sort((a, b) => b - a);

            return startYears.map(startYear => ({
                label: `${startYear}s`,
                value: Array.from({ length: DECADE_LENGTH }, (_, offset) => startYear + offset).join(','),
                ...getDecadeStyle(startYear),
                imageUrl: undefined
            }));
        }

        if (activePicker?.picker?.filter === 'OfficialRatings') {
            return (filters?.OfficialRatings ?? [])
                .slice()
                .sort((a, b) => a.localeCompare(b))
                .map(rating => ({ label: rating, value: rating, ...getRatingStyle(rating), imageUrl: undefined }));
        }

        if (activePicker?.picker?.filter === 'StudioIds') {
            const studios = studiosData ?? [];
            let sorted = [...studios];

            if (tagSort === 'az') {
                sorted = [...studios].sort((a, b) => (a.Name ?? '').localeCompare(b.Name ?? ''));
            } else if (tagSort === 'za') {
                sorted = [...studios].sort((a, b) => (b.Name ?? '').localeCompare(a.Name ?? ''));
            } else if (tagSort === 'most') {
                sorted = [...studios].sort((a, b) => (studioCounts[b.Id ?? ''] ?? 0) - (studioCounts[a.Id ?? ''] ?? 0));
            } else if (tagSort === 'fewest') {
                sorted = [...studios].sort((a, b) => (studioCounts[a.Id ?? ''] ?? 0) - (studioCounts[b.Id ?? ''] ?? 0));
            } else {
                // 'random' — Fisher-Yates shuffle
                for (let i = sorted.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
                }
            }

            return sorted.map(studio => {
                const iconUrl = getStudioIcon(studio.Name ?? '');
                return {
                    label: studio.Name ?? '',
                    value: studio.Id ?? '',
                    Icon: iconUrl ? undefined : activePicker.Icon,
                    iconColor: activePicker.iconColor,
                    imageUrl: iconUrl
                };
            });
        }

        if (activePicker?.picker?.filter === 'Tags' && activePicker.picker.tagList) {
            const curated = new Set(activePicker.picker.tagList.map(t => t.toLowerCase()));
            const available = (filters?.Tags ?? [])
                .filter(tag => curated.has(tag.toLowerCase()));

            let sorted = available;

            if (tagSort === 'az') {
                sorted = [...available].sort((a, b) => a.localeCompare(b));
            } else if (tagSort === 'za') {
                sorted = [...available].sort((a, b) => b.localeCompare(a));
            } else if (tagSort === 'most') {
                sorted = [...available].sort((a, b) => (tagCounts[b] ?? 0) - (tagCounts[a] ?? 0));
            } else if (tagSort === 'fewest') {
                sorted = [...available].sort((a, b) => (tagCounts[a] ?? 0) - (tagCounts[b] ?? 0));
            } else {
                // 'random' — stable shuffle within this picker session.
                const shuffled = [...available];
                for (let i = shuffled.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
                }
                sorted = shuffled;
            }

            return sorted.map(tag => ({
                label: toTitleCase(tag),
                value: tag,
                Icon: activePicker.Icon,
                iconColor: activePicker.iconColor,
                imageUrl: undefined
            }));
        }

        return [];
    }, [activePicker, filters?.Years, filters?.OfficialRatings, filters?.Tags, tagSort, tagCounts, studioCounts, shuffleKey]);

    // Grow the visible slice when the sentinel scrolls into view.
    useEffect(() => {
        const sentinel = sentinelRef.current;
        if (!sentinel || !activePicker) return;

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setDisplayCount(prev => prev + DISPLAY_BATCH);
                }
            },
            { rootMargin: '400px' }
        );
        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [activePicker, displayCount]);

    const goToLibrary = useCallback((search: string) => {
        if (!libraryPath || !libraryId) {
            return;
        }

        const params = new URLSearchParams(search);
        params.set('topParentId', libraryId);
        if (collectionType) {
            params.set('collectionType', collectionType);
        }

        navigate(`${libraryPath}?${params.toString()}`);
    }, [navigate, libraryPath, libraryId, collectionType]);

    const onModeClick = useCallback((definition: BrowseModeDefinition) => {
        if (definition.mode === BrowseMode.Showcase) {
            setActivePicker(definition);
            return;
        }

        if (definition.picker) {
            setActivePicker(definition);
            return;
        }

        // Modes backed by an existing view open that view's tab; the rest seed the sort and
        // filters of the library's default view.
        if (definition.view) {
            const views = LibraryRoutes.find(route => route.type === collectionType)?.views ?? [];
            const index = views.find(view => view.view === definition.view)?.index;
            goToLibrary(index === undefined ? '' : `tab=${index}`);
            return;
        }

        goToLibrary(definition.settings ? `browseMode=${definition.mode}` : '');
    }, [collectionType, goToLibrary]);

    const onPickClick = useCallback((value: string) => {
        if (!activePicker) {
            return;
        }

        goToLibrary(`browseMode=${activePicker.mode}&pick=${encodeURIComponent(value)}`);
    }, [goToLibrary, activePicker]);

    // Showcase multi-level navigation stack. Empty = root categories; each entry
    // is the parent category whose children are currently displayed.
    const [showcaseStack, setShowcaseStack] = useState<ShowcaseCategory[]>([]);
    const [showcasePlaceholder, setShowcasePlaceholder] = useState<string | null>(null);

    const showcaseCategories = useMemo(() => {
        if (showcaseStack.length === 0) {
            return getShowcaseCategories();
        }
        return showcaseStack[showcaseStack.length - 1].children ?? [];
    }, [showcaseStack]);

    const handleShowcasePick = useCallback((category: ShowcaseCategory) => {
        if (category.children) {
            setShowcaseStack(prev => [...prev, category]);
            setShowcasePlaceholder(null);
        } else if (category.mode) {
            onModeClick(category.mode);
        } else {
            setShowcasePlaceholder(category.label);
        }
    }, [onModeClick]);

    const handleShowcaseBack = useCallback(() => {
        setShowcaseStack(prev => prev.slice(0, -1));
        setShowcasePlaceholder(null);
    }, []);

    // Reset Showcase state when the picker closes.
    useEffect(() => {
        if (!activePicker) {
            setShowcaseStack([]);
            setShowcasePlaceholder(null);
        }
    }, [activePicker]);

    const isTagPicker = activePicker?.picker?.filter === 'Tags';
    const isSortablePicker = isTagPicker || activePicker?.picker?.filter === 'StudioIds';
    const togglePickerView = useCallback(() => {
        setPickerView(prev => {
            const next = prev === 'ribbons' ? 'grid' : 'ribbons';
            localStorage.setItem('browsePickerView', next);
            return next;
        });
    }, []);

    const handleSortChange = useCallback((e: SelectChangeEvent<string>) => {
        const value = e.target.value as TagSort;
        setTagSort(value);
        localStorage.setItem('browseTagSort', value);
    }, []);

    return (
        <Page
            id='browseModesPage'
            className='mainAnimatedPage libraryPage'
            title={library?.Name ?? undefined}
        >
            <Box className='padded-left padded-right padded-top padded-bottom-page'>
                <Stack spacing={3}>
                    <Typography variant='h1'>
                        {library?.Name ?? globalize.translate('HeaderBrowseBy')}
                    </Typography>

                    {activePicker ? (
                        activePicker.mode === BrowseMode.Showcase ? (
                            <>
                                <Stack direction='row' alignItems='center' gap={1}>
                                    <IconButton
                                        onClick={showcaseStack.length > 0 ? handleShowcaseBack : () => setActivePicker(null)}
                                        size='small'
                                    >
                                        <ChevronLeft fontSize='small' />
                                    </IconButton>
                                    <Typography variant='h2' sx={{ flexGrow: 1 }}>
                                        {globalize.translate(activePicker.label)}
                                    </Typography>
                                </Stack>
                                {showcasePlaceholder ? (
                                    <Typography variant='body1' sx={{ opacity: 0.7, mt: 2 }}>
                                        <em>{showcasePlaceholder}</em> is planned but not yet built. Check back soon!
                                    </Typography>
                                ) : (
                                    <TileGrid>
                                        {showcaseCategories.map(category => (
                                            <Tile
                                                key={category.label}
                                                label={category.label}
                                                Icon={category.Icon}
                                                iconColor={category.iconColor}
                                                onClick={() => handleShowcasePick(category)}
                                            />
                                        ))}
                                    </TileGrid>
                                )}
                            </>
                        ) : (
                        <>
                            <Stack direction='row' alignItems='center' gap={1}>
                                <IconButton onClick={() => setActivePicker(null)} size='small'>
                                    <ChevronLeft fontSize='small' />
                                </IconButton>
                                <Typography variant='h2' sx={{ flexGrow: 1 }}>
                                    {globalize.translate(activePicker.label)}
                                </Typography>
                                {isSortablePicker && (
                                    <FormControl size='small' sx={{ minWidth: 130 }}>
                                        <Select
                                            value={tagSort}
                                            onChange={handleSortChange}
                                            inputProps={{ 'aria-label': 'Sort order' }}
                                        >
                                            <MenuItem value='random'>Random</MenuItem>
                                            <MenuItem value='az'>A — Z</MenuItem>
                                            <MenuItem value='za'>Z — A</MenuItem>
                                            <MenuItem value='most'>Most items</MenuItem>
                                            <MenuItem value='fewest'>Fewest items</MenuItem>
                                        </Select>
                                    </FormControl>
                                )}
                                {(isTagPicker || activePicker?.picker?.filter === 'StudioIds') && (
                                    <Tooltip title='Shuffle'>
                                        <IconButton onClick={handleShuffle} size='small'>
                                            <Shuffle fontSize='small' />
                                        </IconButton>
                                    </Tooltip>
                                )}
                                {isTagPicker && (
                                    <Tooltip title={pickerView === 'ribbons' ? 'Switch to grid' : 'Switch to shelves'}>
                                        <IconButton onClick={togglePickerView} size='small'>
                                            {pickerView === 'ribbons' ? <ViewModule fontSize='small' /> : <ViewStream fontSize='small' />}
                                        </IconButton>
                                    </Tooltip>
                                )}
                            </Stack>

                            {isTagPicker && pickerView === 'ribbons' ? (
                                <Stack spacing={2}>
                                    {pickOptions.slice(0, displayCount).map(option => (
                                        <TagRibbonsSection
                                            key={option.value}
                                            tagName={option.value}
                                            parentId={libraryId ?? ''}
                                            collectionType={collectionType ?? undefined}
                                            itemType={itemKind ? [itemKind] : []}
                                        />
                                    ))}
                                    {displayCount < pickOptions.length && (
                                        <Box ref={sentinelRef} sx={{ height: 1 }} />
                                    )}
                                </Stack>
                            ) : (
                                <>
                                    <TileGrid large={activePicker?.picker?.filter === 'StudioIds'}>
                                        {pickOptions.slice(0, displayCount).map(option => (
                                            <PickTile
                                                key={option.value}
                                                label={option.label}
                                                value={option.value}
                                                Icon={option.Icon}
                                                iconColor={option.iconColor}
                                                imageUrl={option.imageUrl}
                                                large={activePicker?.picker?.filter === 'StudioIds'}
                                                onSelect={onPickClick}
                                            />
                                        ))}
                                    </TileGrid>
                                    {displayCount < pickOptions.length && (
                                        <Box ref={sentinelRef} sx={{ height: 1 }} />
                                    )}
                                </>
                            )}
                        </>
                    )
                ) : (
                        <>
                            <TileGrid>
                                {browseModes?.filter(d => d.mode !== BrowseMode.Showcase).map(definition => (
                                    <BrowseModeTile
                                        key={definition.mode}
                                        definition={definition}
                                        onSelect={onModeClick}
                                    />
                                ))}
                            </TileGrid>
                            {browseModes?.find(d => d.mode === BrowseMode.Showcase) && (
                                <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
                                    <Box sx={{ width: '100%', maxWidth: '320px' }}>
                                        <BrowseModeTile
                                            definition={browseModes.find(d => d.mode === BrowseMode.Showcase)!}
                                            onSelect={onModeClick}
                                        />
                                    </Box>
                                </Box>
                            )}
                        </>
                    )}
                </Stack>
            </Box>
        </Page>
    );
};

export default Browse;
