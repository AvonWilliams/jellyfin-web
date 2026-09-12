import { ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models/item-sort-by';
import { SortOrder } from '@jellyfin/sdk/lib/generated-client/models/sort-order';
import AutoStories from '@mui/icons-material/AutoStories';
import BeachAccess from '@mui/icons-material/BeachAccess';
import Celebration from '@mui/icons-material/Celebration';
import EmojiEvents from '@mui/icons-material/EmojiEvents';
import Explore from '@mui/icons-material/Explore';
import Favorite from '@mui/icons-material/Favorite';
import FilterVintage from '@mui/icons-material/FilterVintage';
import Movie from '@mui/icons-material/Movie';
import Recommend from '@mui/icons-material/Recommend';
import Star from '@mui/icons-material/Star';
import Theaters from '@mui/icons-material/Theaters';
import type { SvgIconComponent } from '@mui/icons-material';

import type { BrowseModeDefinition } from 'types/browseMode';

/**
 * A node in the Showcase discovery tree. Categories with children drill deeper;
 * leaf categories carry a {@link mode} that behaves like a {@link BrowseModeDefinition}.
 */
export interface ShowcaseCategory {
    label: string;
    Icon: SvgIconComponent;
    iconColor: string;
    children?: ShowcaseCategory[];
    /** Leaf behaviour — delegates to the existing browse-mode navigation. */
    mode?: BrowseModeDefinition;
}

const seasonalChildren: ShowcaseCategory[] = [
    {
        label: 'Christmas',
        Icon: Celebration,
        iconColor: '#E53935'
    },
    {
        label: 'Halloween',
        Icon: Theaters,
        iconColor: '#FF7043'
    },
    {
        label: "Valentine's Day",
        Icon: Favorite,
        iconColor: '#EC407A'
    },
    {
        label: 'Summer',
        Icon: BeachAccess,
        iconColor: '#FFB300'
    }
];

const adaptationsChildren: ShowcaseCategory[] = [
    {
        label: 'Based on a Book',
        Icon: AutoStories,
        iconColor: '#8D6E63'
    },
    {
        label: 'Based on a True Story',
        Icon: AutoStories,
        iconColor: '#78909C'
    },
    {
        label: 'Based on a Comic',
        Icon: AutoStories,
        iconColor: '#E53935'
    }
];

const awardsChildren: ShowcaseCategory[] = [
    {
        label: 'Oscar Winners',
        Icon: EmojiEvents,
        iconColor: '#FFB300'
    },
    {
        label: 'BAFTA Winners',
        Icon: EmojiEvents,
        iconColor: '#B8860B'
    },
    {
        label: "Palme d'Or Winners",
        Icon: EmojiEvents,
        iconColor: '#66BB6A'
    }
];

const showcaseCategories: ShowcaseCategory[] = [
    {
        label: 'Spotlight',
        Icon: Star,
        iconColor: '#FFB300'
    },
    {
        label: 'Awards',
        Icon: EmojiEvents,
        iconColor: '#FFB300',
        children: awardsChildren
    },
    {
        label: 'Franchises',
        Icon: Movie,
        iconColor: '#42A5F5',
        children: [
            { label: 'Marvel', Icon: Movie, iconColor: '#E53935' },
            { label: 'Star Wars', Icon: Movie, iconColor: '#FFB300' },
            { label: 'Harry Potter', Icon: Movie, iconColor: '#7B1FA2' },
            { label: 'James Bond', Icon: Movie, iconColor: '#1565C0' },
            { label: 'Jurassic Park', Icon: Movie, iconColor: '#2E7D32' },
            { label: 'Middle-earth', Icon: Movie, iconColor: '#8D6E63' }
        ]
    },
    {
        label: 'Adaptations',
        Icon: AutoStories,
        iconColor: '#8D6E63',
        children: adaptationsChildren
    },
    {
        label: 'Seasonal',
        Icon: Celebration,
        iconColor: '#43A047',
        children: seasonalChildren
    },
    {
        label: 'Around the World',
        Icon: Explore,
        iconColor: '#5C6BC0'
    },
    {
        label: 'Staff Picks',
        Icon: Recommend,
        iconColor: '#EC407A'
    },
    {
        label: 'Cult Classics',
        Icon: FilterVintage,
        iconColor: '#FF7043'
    }
];

export const getShowcaseCategories = (): ShowcaseCategory[] => showcaseCategories;
