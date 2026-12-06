<?php
/**
 * Notas Theme Functions
 *
 * @package Notas
 */

// Load the theme's layout styles in the editor canvas too, so the Site Editor matches the front end
if ( ! function_exists( 'notas_setup' ) ) :
	function notas_setup() {
		add_editor_style( 'assets/css/custom.css' );
	}
endif;
add_action( 'after_setup_theme', 'notas_setup' );

require_once get_theme_file_path( 'inc/checklist.php' );
require_once get_theme_file_path( 'inc/front-editor.php' );
require_once get_theme_file_path( 'inc/color-scheme.php' );
require_once get_theme_file_path( 'inc/note-trash.php' );
require_once get_theme_file_path( 'inc/follow-ups.php' );

// Register custom block pattern category
if ( ! function_exists( 'notas_register_patterns' ) ) :
	function notas_register_patterns() {
		register_block_pattern_category(
			'notas',
			array(
				'label' => __( 'Notas', 'notas' ),
			)
		);
	}
endif;
add_action( 'init', 'notas_register_patterns' );

// Enqueue custom styles and scripts
if ( ! function_exists( 'notas_enqueue_assets' ) ) :
	function notas_enqueue_assets() {
		// Enqueue custom CSS for interactivity and mobile
		wp_enqueue_style(
			'notas-custom',
			get_template_directory_uri() . '/assets/css/custom.css',
			array(),
			wp_get_theme()->get( 'Version' )
		);

		// Enqueue AJAX post navigation JavaScript
		wp_enqueue_script(
			'notas-post-navigation',
			get_template_directory_uri() . '/assets/js/post-navigation.js',
			array(),
			wp_get_theme()->get( 'Version' ),
			true
		);

		// Enqueue search JavaScript
		wp_enqueue_script(
			'notas-search',
			get_template_directory_uri() . '/assets/js/search.js',
			array(),
			wp_get_theme()->get( 'Version' ),
			true
		);

		// Enqueue collapsible sidebar JavaScript
		wp_enqueue_script(
			'notas-sidebar-toggle',
			get_template_directory_uri() . '/assets/js/sidebar-toggle.js',
			array(),
			wp_get_theme()->get( 'Version' ),
			true
		);

		wp_localize_script(
			'notas-sidebar-toggle',
			'notasSidebar',
			array(
				'hide' => __( 'Hide sidebar', 'notas' ),
				'show' => __( 'Show sidebar', 'notas' ),
			)
		);

		// Reply links in threaded comments. Core only loads this on notes open
		// for comments, and notes after the first arrive by AJAX navigation.
		if ( get_option( 'thread_comments' ) ) {
			wp_enqueue_script( 'comment-reply' );
		}

		// Localize script with AJAX URL
		wp_localize_script(
			'notas-search',
			'notasSearch',
			array(
				'ajaxUrl' => admin_url( 'admin-ajax.php' ),
			)
		);
	}
endif;
add_action( 'wp_enqueue_scripts', 'notas_enqueue_assets' );

// The note shown in the reader: the queried post, or on the home page the most recently edited note
if ( ! function_exists( 'notas_current_note_id' ) ) :
	function notas_current_note_id() {
		if ( is_single() || is_page() ) {
			return get_queried_object_id();
		}
		if ( is_home() && ! is_paged() ) {
			$latest = get_posts(
				array(
					'posts_per_page' => 1,
					'orderby'        => 'modified',
					'order'          => 'DESC',
					'fields'         => 'ids',
				)
			);
			return $latest ? (int) $latest[0] : 0;
		}
		return 0;
	}
endif;

// Restore a collapsed sidebar before first paint, so it doesn't flash open
if ( ! function_exists( 'notas_sidebar_state_script' ) ) :
	function notas_sidebar_state_script() {
		wp_print_inline_script_tag(
			"try{if(localStorage.getItem('notas-sidebar-collapsed')==='1'){document.documentElement.classList.add('notas-sidebar-collapsed')}}catch(e){}"
		);
	}
endif;
add_action( 'wp_head', 'notas_sidebar_state_script', 1 );

// Add current post class to body for CSS targeting
if ( ! function_exists( 'notas_body_classes' ) ) :
	function notas_body_classes( $classes ) {
		$current = notas_current_note_id();
		if ( $current ) {
			$classes[] = 'current-post-' . $current;
		}
		return $classes;
	}
endif;
add_filter( 'body_class', 'notas_body_classes' );

// The note list's date bands, newest first: label and how a note's time shows in it
if ( ! function_exists( 'notas_note_list_bands' ) ) :
	function notas_note_list_bands() {
		return array(
			'today'            => array(
				'label'  => __( 'Today', 'notas' ),
				'format' => get_option( 'time_format' ),
			),
			'yesterday'        => array(
				'label'  => __( 'Yesterday', 'notas' ),
				'format' => get_option( 'time_format' ),
			),
			'previous_7_days'  => array(
				'label'  => __( 'Previous 7 Days', 'notas' ),
				'format' => 'l',
			),
			'previous_30_days' => array(
				'label'  => __( 'Previous 30 Days', 'notas' ),
				'format' => 'M j',
			),
			'older'            => array(
				'label'  => __( 'Older', 'notas' ),
				'format' => 'M j, Y',
			),
		);
	}
endif;

// Which band a date falls in, by calendar day in the site's timezone
if ( ! function_exists( 'notas_note_list_band' ) ) :
	function notas_note_list_band( $date ) {
		static $today = null;
		if ( null === $today ) {
			$today = new DateTimeImmutable( 'today', wp_timezone() );
		}

		$diff_days = $date ? (int) $today->diff( $date->setTime( 0, 0 ) )->days : PHP_INT_MAX;

		if ( 0 === $diff_days ) {
			return 'today';
		} elseif ( 1 === $diff_days ) {
			return 'yesterday';
		} elseif ( $diff_days <= 7 ) {
			return 'previous_7_days';
		} elseif ( $diff_days <= 30 ) {
			return 'previous_30_days';
		}
		return 'older';
	}
endif;

/**
 * One row of the note list. Styling lives in assets/css/custom.css.
 *
 * @param WP_Post $post The note.
 * @param array   $args {
 *     @type int                $current_post_id The note in the reader.
 *     @type string             $search_query    Search term to highlight.
 *     @type DateTimeImmutable  $date            Date to show; defaults to the note's last edit.
 *     @type int                $follow_ups      Number of follow-ups, for a parent in the grouped list.
 *     @type bool               $expanded        Whether those follow-ups are showing.
 *     @type string             $class           Extra classes for the row.
 * }
 */
if ( ! function_exists( 'notas_render_note_list_item' ) ) :
	function notas_render_note_list_item( $post, $args = array() ) {
		$args = wp_parse_args(
			$args,
			array(
				'current_post_id' => 0,
				'search_query'    => '',
				'date'            => null,
				'follow_ups'      => 0,
				'expanded'        => false,
				'class'           => '',
			)
		);

		$is_current = ( $post->ID === (int) $args['current_post_id'] );
		$can_trash  = current_user_can( 'delete_post', $post->ID );
		$title      = get_the_title( $post );
		$title      = '' !== $title ? wp_strip_all_tags( $title ) : __( 'Untitled note', 'notas' );
		$date       = $args['date'] ? $args['date'] : get_post_datetime( $post, 'modified' );
		$bands      = notas_note_list_bands();
		$format     = $bands[ notas_note_list_band( $date ) ]['format'];

		$classes = array( 'note-list-item' );
		if ( $is_current ) {
			$classes[] = 'is-current-post';
		}
		if ( $can_trash ) {
			$classes[] = 'can-trash';
		}
		if ( $args['follow_ups'] ) {
			$classes[] = 'has-follow-ups';
		}
		if ( $args['class'] ) {
			$classes[] = $args['class'];
		}

		echo '<li class="' . esc_attr( implode( ' ', $classes ) ) . '" data-post-id="' . esc_attr( $post->ID ) . '">';

		if ( $args['follow_ups'] ) {
			/* translators: %s: note title */
			$toggle_label = sprintf( __( 'Follow-ups to “%s”', 'notas' ), $title );
			echo '<button type="button" class="note-list-item__toggle" aria-expanded="' . ( $args['expanded'] ? 'true' : 'false' ) . '" aria-controls="notas-follow-ups-' . esc_attr( $post->ID ) . '" aria-label="' . esc_attr( $toggle_label ) . '">';
			echo '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true" focusable="false"><path d="M9 6.5v11l8-5.5z"/></svg>';
			echo '</button>';
		}

		echo '<a class="note-list-item__link" href="' . esc_url( get_permalink( $post ) ) . '"' . ( $is_current ? ' aria-current="page"' : '' ) . '>';
		echo '<span class="note-list-item__title">' . notas_highlight_term( $title, $args['search_query'] ) . '</span>';
		echo '<span class="note-list-item__meta">';
		if ( 'publish' !== $post->post_status ) {
			echo '<span class="note-list-item__draft">' . esc_html__( 'Draft', 'notas' ) . '</span>';
		}
		echo '<time datetime="' . esc_attr( $date ? $date->format( 'c' ) : '' ) . '">' . esc_html( $date ? wp_date( $format, $date->getTimestamp() ) : '' ) . '</time>';
		if ( $args['follow_ups'] ) {
			/* translators: %s: number of follow-ups */
			echo '<span class="note-list-item__count">' . esc_html( sprintf( _n( '%s follow-up', '%s follow-ups', $args['follow_ups'], 'notas' ), number_format_i18n( $args['follow_ups'] ) ) ) . '</span>';
		} else {
			echo esc_html( wp_trim_words( get_the_excerpt( $post ), 14, '…' ) );
		}
		echo '</span>';
		echo '</a>';

		if ( $can_trash ) {
			/* translators: %s: note title */
			$trash_label = sprintf( __( 'Move “%s” to Trash', 'notas' ), $title );
			echo '<button type="button" class="note-list-item__trash" aria-label="' . esc_attr( $trash_label ) . '" title="' . esc_attr__( 'Move to Trash', 'notas' ) . '">';
			echo '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4.5 6.5h15M9.5 6.5V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.5M6.5 6.5l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12M10 10.5v6M14 10.5v6"/></svg>';
			echo '</button>';
		}

		echo '</li>';
	}
endif;

// "No notes" in place of the list
if ( ! function_exists( 'notas_note_list_empty' ) ) :
	function notas_note_list_empty( $search_query ) {
		echo '<p class="notas-list-empty">';
		if ( '' !== $search_query ) {
			/* translators: %s: search term */
			printf( esc_html__( 'No notes match “%s”.', 'notas' ), esc_html( $search_query ) );
		} else {
			esc_html_e( 'No notes yet.', 'notas' );
		}
		echo '</p>';
	}
endif;

// The query for the notes a visitor may see in the list
if ( ! function_exists( 'notas_note_list_query_args' ) ) :
	function notas_note_list_query_args( $search_query = '' ) {
		$args = array(
			'post_type'   => 'post',
			'post_status' => 'publish',
			'orderby'     => array(
				'modified' => 'DESC',
				'ID'       => 'DESC',
			),
		);

		// Add search query if provided
		if ( '' !== $search_query ) {
			$args['s'] = $search_query;
		}

		// Writers also see their drafts (editors see everyone's), marked "Draft"
		if ( current_user_can( 'edit_posts' ) ) {
			$args['post_status']      = array( 'publish', 'draft', 'pending' );
			$args['suppress_filters'] = false;
		}

		return $args;
	}
endif;

// Run get_posts() with the note list's draft scope
if ( ! function_exists( 'notas_note_list_get_posts' ) ) :
	function notas_note_list_get_posts( $args ) {
		$with_drafts = current_user_can( 'edit_posts' );
		if ( $with_drafts ) {
			add_filter( 'posts_where', 'notas_note_list_draft_scope' );
		}
		$posts = get_posts( $args );
		if ( $with_drafts ) {
			remove_filter( 'posts_where', 'notas_note_list_draft_scope' );
		}
		return $posts;
	}
endif;

// Build one page of the date-grouped note list
if ( ! function_exists( 'notas_get_note_list' ) ) :
	function notas_get_note_list( $search_query = '', $current_post_id = 0, $offset = 0, $per_page = 30 ) {
		$args = notas_note_list_query_args( $search_query );

		// Get total count for pagination
		$total_posts = count( notas_note_list_get_posts( array_merge( $args, array( 'posts_per_page' => -1, 'fields' => 'ids' ) ) ) );

		$posts = notas_note_list_get_posts( array_merge( $args, array( 'posts_per_page' => $per_page, 'offset' => $offset ) ) );

		$groups = array_fill_keys( array_keys( notas_note_list_bands() ), array() );
		foreach ( $posts as $post ) {
			$groups[ notas_note_list_band( get_post_datetime( $post, 'modified' ) ) ][] = $post;
		}

		ob_start();

		if ( empty( $posts ) ) {
			notas_note_list_empty( $search_query );
		} else {
			foreach ( notas_note_list_bands() as $band => $info ) {
				if ( empty( $groups[ $band ] ) ) {
					continue;
				}

				echo '<section class="notas-group">';
				echo '<h2 class="notas-group__label">' . esc_html( $info['label'] ) . '</h2>';
				echo '<ul class="notas-group__list">';
				foreach ( $groups[ $band ] as $post ) {
					notas_render_note_list_item(
						$post,
						array(
							'current_post_id' => $current_post_id,
							'search_query'    => $search_query,
						)
					);
				}
				echo '</ul>';
				echo '</section>';
			}
		}

		$html = ob_get_clean();

		return array(
			'html'     => $html,
			'total'    => $total_posts,
			'loaded'   => $offset + count( $posts ),
			'has_more' => ( $offset + count( $posts ) ) < $total_posts,
		);
	}
endif;

/**
 * One page of the note list grouped by follow-ups (see inc/follow-ups.php):
 * notes that aren't follow-ups, each with its follow-ups tucked under it.
 * A group sits where its most recent edit would put it, parent or follow-up.
 * $offset and $per_page count groups.
 */
if ( ! function_exists( 'notas_get_grouped_note_list' ) ) :
	function notas_get_grouped_note_list( $current_post_id = 0, $offset = 0, $per_page = 30 ) {
		// Every visible note's parent, newest edit first
		$parents = notas_note_list_get_posts(
			array_merge(
				notas_note_list_query_args(),
				array(
					'posts_per_page' => -1,
					'fields'         => 'id=>parent',
				)
			)
		);

		$roots     = array();
		$latest    = array();
		$follow_up = array();
		foreach ( $parents as $id => $parent ) {
			// A follow-up joins its parent's group when the parent is listed too
			$root = ( $parent && isset( $parents[ $parent ] ) && 0 === $parents[ $parent ] ) ? $parent : $id;
			if ( ! isset( $follow_up[ $root ] ) ) {
				$roots[]            = $root;
				$latest[ $root ]    = $id;
				$follow_up[ $root ] = array();
			}
			if ( $root !== $id ) {
				$follow_up[ $root ][] = $id;
			}
		}

		$page = array_slice( $roots, $offset, $per_page );
		$ids  = array();
		foreach ( $page as $root ) {
			$ids = array_merge( $ids, array( $root, $latest[ $root ] ), $follow_up[ $root ] );
		}
		_prime_post_caches( array_unique( $ids ) );

		$groups = array_fill_keys( array_keys( notas_note_list_bands() ), array() );
		foreach ( $page as $root ) {
			$date                                          = get_post_datetime( $latest[ $root ], 'modified' );
			$groups[ notas_note_list_band( $date ) ][ $root ] = $date;
		}

		ob_start();

		if ( empty( $page ) ) {
			notas_note_list_empty( '' );
		} else {
			foreach ( notas_note_list_bands() as $band => $info ) {
				if ( empty( $groups[ $band ] ) ) {
					continue;
				}

				echo '<section class="notas-group">';
				echo '<h2 class="notas-group__label">' . esc_html( $info['label'] ) . '</h2>';
				echo '<ul class="notas-group__list">';
				foreach ( $groups[ $band ] as $root => $date ) {
					$children = $follow_up[ $root ];
					// Open the group that holds the note in the reader
					$expanded = in_array( (int) $current_post_id, $children, true );

					notas_render_note_list_item(
						get_post( $root ),
						array(
							'current_post_id' => $current_post_id,
							'date'            => $date,
							'follow_ups'      => count( $children ),
							'expanded'        => $expanded,
						)
					);

					if ( $children ) {
						echo '<li class="notas-follow-ups" id="notas-follow-ups-' . esc_attr( $root ) . '"' . ( $expanded ? '' : ' hidden' ) . '>';
						echo '<ul class="notas-follow-ups__list">';
						foreach ( $children as $child ) {
							notas_render_note_list_item(
								get_post( $child ),
								array(
									'current_post_id' => $current_post_id,
									'class'           => 'is-follow-up',
								)
							);
						}
						echo '</ul>';
						echo '</li>';
					}
				}
				echo '</ul>';
				echo '</section>';
			}
		}

		$html = ob_get_clean();

		return array(
			'html'     => $html,
			'total'    => count( $roots ),
			'loaded'   => $offset + count( $page ),
			'has_more' => ( $offset + count( $page ) ) < count( $roots ),
		);
	}
endif;

// Only the current user's drafts, unless they can edit everyone's
if ( ! function_exists( 'notas_note_list_draft_scope' ) ) :
	function notas_note_list_draft_scope( $where ) {
		global $wpdb;
		if ( current_user_can( 'edit_others_posts' ) ) {
			return $where;
		}
		return $where . $wpdb->prepare(
			" AND ( {$wpdb->posts}.post_status = 'publish' OR {$wpdb->posts}.post_author = %d )",
			get_current_user_id()
		);
	}
endif;

// AJAX handler for post search
if ( ! function_exists( 'notas_search_posts_ajax' ) ) :
	function notas_search_posts_ajax() {
		$search_query    = isset( $_POST['search'] ) ? sanitize_text_field( wp_unslash( $_POST['search'] ) ) : '';
		$current_post_id = isset( $_POST['current_post_id'] ) ? intval( $_POST['current_post_id'] ) : 0;
		$offset          = isset( $_POST['offset'] ) ? max( 0, intval( $_POST['offset'] ) ) : 0;
		$per_page        = isset( $_POST['per_page'] ) ? min( 50, max( 1, intval( $_POST['per_page'] ) ) ) : 30;

		// Grouped by follow-ups, unless searching
		if ( ! empty( $_POST['grouped'] ) && '' === $search_query ) {
			wp_send_json_success( notas_get_grouped_note_list( $current_post_id, $offset, $per_page ) );
		}

		wp_send_json_success( notas_get_note_list( $search_query, $current_post_id, $offset, $per_page ) );
	}
endif;
add_action( 'wp_ajax_notas_search_posts', 'notas_search_posts_ajax' );
add_action( 'wp_ajax_nopriv_notas_search_posts', 'notas_search_posts_ajax' );

// Wrap search matches in <mark> so the list shows why a note matched
if ( ! function_exists( 'notas_highlight_term' ) ) :
	function notas_highlight_term( $text, $term ) {
		if ( '' === $term ) {
			return esc_html( $text );
		}
		$parts = preg_split( '/(' . preg_quote( $term, '/' ) . ')/iu', $text, -1, PREG_SPLIT_DELIM_CAPTURE );
		$html  = '';
		foreach ( $parts as $i => $part ) {
			// Odd indexes are the captured matches.
			$html .= ( $i % 2 ) ? '<mark>' . esc_html( $part ) . '</mark>' : esc_html( $part );
		}
		return $html;
	}
endif;

// Top-of-note date: last edited, or the published date if the note was never edited.
// (The modified-date Date block renders nothing until a note is edited after publishing.)
if ( ! function_exists( 'notas_last_edited_date_fallback' ) ) :
	function notas_last_edited_date_fallback( $block_content, $block, $instance ) {
		if ( '' !== trim( $block_content ) || false === strpos( $block['attrs']['className'] ?? '', 'notas-last-edited' ) ) {
			return $block_content;
		}
		$attrs = $block['attrs'];
		unset( $attrs['displayType'] );
		$attrs['className'] = trim( str_replace( 'notas-last-edited', '', $attrs['className'] ) );

		return ( new WP_Block(
			array(
				'blockName'    => 'core/post-date',
				'attrs'        => $attrs,
				'innerBlocks'  => array(),
				'innerHTML'    => '',
				'innerContent' => array(),
			),
			$instance->context
		) )->render();
	}
endif;
add_filter( 'render_block_core/post-date', 'notas_last_edited_date_fallback', 10, 3 );

// "Originally published" only once a note is actually published
if ( ! function_exists( 'notas_hide_unpublished_date' ) ) :
	function notas_hide_unpublished_date( $block_content, $block ) {
		if ( false === strpos( $block['attrs']['className'] ?? '', 'notas-published' ) ) {
			return $block_content;
		}
		return 'publish' === get_post_status() ? $block_content : '';
	}
endif;
add_filter( 'render_block_core/group', 'notas_hide_unpublished_date', 10, 2 );

// Previous and Next (core Post Navigation Link blocks) follow the note list:
// newest edit first, so Previous is the note above and Next the one below.
// Core goes by published date, which wouldn't match the list.
if ( ! function_exists( 'notas_adjacent_post_where' ) ) :
	function notas_adjacent_post_where( $where, $in_same_term, $excluded_terms, $taxonomy, $post ) {
		global $wpdb;

		if ( ! $post || 'post' !== $post->post_type ) {
			return $where;
		}

		$op = 'get_previous_post_where' === current_filter() ? '>' : '<';

		return preg_replace(
			"/p\.post_date [<>] '[^']*'/",
			$wpdb->prepare(
				"( p.post_modified {$op} %s OR ( p.post_modified = %s AND p.ID {$op} %d ) )",
				$post->post_modified,
				$post->post_modified,
				$post->ID
			),
			$where,
			1
		);
	}
endif;
add_filter( 'get_previous_post_where', 'notas_adjacent_post_where', 10, 5 );
add_filter( 'get_next_post_where', 'notas_adjacent_post_where', 10, 5 );

if ( ! function_exists( 'notas_adjacent_post_sort' ) ) :
	function notas_adjacent_post_sort( $order_by, $post ) {
		if ( ! $post || 'post' !== $post->post_type ) {
			return $order_by;
		}

		$order = 'get_previous_post_sort' === current_filter() ? 'ASC' : 'DESC';

		return "ORDER BY p.post_modified {$order}, p.ID {$order} LIMIT 1";
	}
endif;
add_filter( 'get_previous_post_sort', 'notas_adjacent_post_sort', 10, 2 );
add_filter( 'get_next_post_sort', 'notas_adjacent_post_sort', 10, 2 );

// The home page shows the latest note too, but core only renders Previous and
// Next on single posts. Render them there for the note in the home query.
if ( ! function_exists( 'notas_post_navigation_link_on_home' ) ) :
	function notas_post_navigation_link_on_home( $args, $block_type ) {
		if ( 'core/post-navigation-link' !== $block_type || empty( $args['render_callback'] ) ) {
			return $args;
		}

		$render                  = $args['render_callback'];
		$args['render_callback'] = function ( $attributes, $content, $block ) use ( $render ) {
			global $wp_query;

			if ( is_singular() || ! is_home() || ! get_post() || ! $wp_query ) {
				return $render( $attributes, $content, $block );
			}

			$wp_query->is_singular = true;
			try {
				return $render( $attributes, $content, $block );
			} finally {
				$wp_query->is_singular = false;
			}
		};

		return $args;
	}
endif;
add_filter( 'register_block_type_args', 'notas_post_navigation_link_on_home', 10, 2 );

// Render the first page of the note list into the sidebar's list group, so it shows before JS runs
if ( ! function_exists( 'notas_render_note_list_block' ) ) :
	function notas_render_note_list_block( $block_content, $block ) {
		if ( 'notas-posts-container' !== ( $block['attrs']['anchor'] ?? '' ) || is_admin() || wp_is_serving_rest_request() ) {
			return $block_content;
		}

		$current = notas_current_note_id();
		$list    = notas_get_note_list( '', $current, 0, 30 );
		$html    = $list['html'];

		// With follow-ups on the site, both views are on the page and the head
		// script's class picks one (see inc/follow-ups.php), so the list never
		// changes after it shows. search.js keeps the chosen one.
		if ( notas_site_has_follow_ups() ) {
			$grouped = notas_get_grouped_note_list( $current, 0, 30 );
			$html    = sprintf(
				'<div class="notas-list-view" data-view="flat" data-loaded="%1$s" data-has-more="%2$s">%3$s</div><div class="notas-list-view" data-view="grouped" data-loaded="%4$s" data-has-more="%5$s">%6$s</div>',
				esc_attr( $list['loaded'] ),
				$list['has_more'] ? 'true' : 'false',
				$list['html'],
				esc_attr( $grouped['loaded'] ),
				$grouped['has_more'] ? 'true' : 'false',
				$grouped['html']
			);
		}

		$processor = new WP_HTML_Tag_Processor( $block_content );
		if ( $processor->next_tag() ) {
			$processor->set_attribute( 'data-loaded', (string) $list['loaded'] );
			$processor->set_attribute( 'data-has-more', $list['has_more'] ? 'true' : 'false' );
			$block_content = $processor->get_updated_html();
		}

		// The saved group is empty, so its closing tag is the last </div>.
		$close = strrpos( $block_content, '</div>' );
		if ( false === $close ) {
			return $block_content;
		}
		return substr( $block_content, 0, $close ) . $html . substr( $block_content, $close );
	}
endif;
add_filter( 'render_block_core/group', 'notas_render_note_list_block', 10, 2 );
