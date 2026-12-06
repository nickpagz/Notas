<?php
/**
 * Follow-ups: a note can follow up on another note.
 *
 * The link is the post's own post_parent, which WordPress keeps for posts
 * too but doesn't show anywhere. It goes one level deep: a follow-up's
 * parent is never itself a follow-up, and a note with follow-ups can't
 * become one. Choosing a follow-up as the parent links to its parent instead.
 *
 * Where it shows:
 * - The Follow-ups block under the note's title (blocks/follow-ups).
 * - The note list, grouped by parent when a visitor turns that on with the
 *   Group Follow-ups block (blocks/group-toggle; the list is in functions.php).
 * - "Follow-up to" in the editor's settings, in wp-admin and on the front end
 *   (assets/js/follow-up-picker.js), saved through the REST field notas_parent.
 *
 * A follow-up whose parent is trashed, deleted or unpublished shows as an
 * ordinary note.
 *
 * @package Notas
 */

// Register the Follow-ups and Group Follow-ups blocks
if ( ! function_exists( 'notas_register_follow_up_blocks' ) ) :
	function notas_register_follow_up_blocks() {
		register_block_type( get_theme_file_path( 'blocks/follow-ups' ) );
		register_block_type( get_theme_file_path( 'blocks/group-toggle' ) );
	}
endif;
add_action( 'init', 'notas_register_follow_up_blocks' );

/* ---------- Reading the link ---------- */

// The published note a note follows up on, or null
if ( ! function_exists( 'notas_follow_up_parent' ) ) :
	function notas_follow_up_parent( $post ) {
		$post = get_post( $post );
		if ( ! $post || 'post' !== $post->post_type || ! $post->post_parent ) {
			return null;
		}

		$parent = get_post( $post->post_parent );
		if ( ! $parent || 'post' !== $parent->post_type || 'publish' !== $parent->post_status || $parent->post_parent || $parent->ID === $post->ID ) {
			return null;
		}

		return $parent;
	}
endif;

// A note's published follow-ups, newest edit first
if ( ! function_exists( 'notas_follow_ups' ) ) :
	function notas_follow_ups( $post ) {
		$post = get_post( $post );
		if ( ! $post || 'post' !== $post->post_type || $post->post_parent ) {
			return array();
		}

		return get_posts(
			array(
				'post_type'      => 'post',
				'post_status'    => 'publish',
				'post_parent'    => $post->ID,
				'posts_per_page' => -1,
				'orderby'        => array(
					'modified' => 'DESC',
					'ID'       => 'DESC',
				),
			)
		);
	}
endif;

// Whether any published note follows up on another published note
if ( ! function_exists( 'notas_site_has_follow_ups' ) ) :
	function notas_site_has_follow_ups() {
		global $wpdb;
		static $has = null;

		if ( null === $has ) {
			$has = (bool) $wpdb->get_var(
				"SELECT 1 FROM {$wpdb->posts} AS child
				INNER JOIN {$wpdb->posts} AS parent ON parent.ID = child.post_parent
				WHERE child.post_type = 'post' AND child.post_status = 'publish'
				AND parent.post_type = 'post' AND parent.post_status = 'publish' AND parent.post_parent = 0
				LIMIT 1"
			);
		}

		return $has;
	}
endif;

/* ---------- Setting the link ---------- */

/**
 * The parent to store for a note, following the one-level rule.
 *
 * @param int $post_id   The note (0 for one not saved yet).
 * @param int $parent_id The note chosen as its parent; 0 for none.
 * @return int|WP_Error
 */
if ( ! function_exists( 'notas_follow_up_parent_to_store' ) ) :
	function notas_follow_up_parent_to_store( $post_id, $parent_id ) {
		$parent_id = (int) $parent_id;
		if ( ! $parent_id ) {
			return 0;
		}

		$parent = get_post( $parent_id );
		if ( ! $parent || 'post' !== $parent->post_type || 'trash' === $parent->post_status ) {
			return new WP_Error( 'notas_follow_up_missing', __( 'That note doesn’t exist any more.', 'notas' ), array( 'status' => 400 ) );
		}

		// A follow-up's parent stands in for it, so there's only ever one level
		if ( $parent->post_parent ) {
			$parent = get_post( $parent->post_parent );
			if ( ! $parent || 'post' !== $parent->post_type ) {
				return new WP_Error( 'notas_follow_up_missing', __( 'That note doesn’t exist any more.', 'notas' ), array( 'status' => 400 ) );
			}
		}

		if ( $post_id && $parent->ID === (int) $post_id ) {
			return new WP_Error( 'notas_follow_up_self', __( 'A note can’t follow up on itself.', 'notas' ), array( 'status' => 400 ) );
		}

		if ( $post_id && notas_follow_ups_any_status( $post_id ) ) {
			return new WP_Error( 'notas_follow_up_has_follow_ups', __( 'This note has follow-ups of its own, so it can’t be a follow-up.', 'notas' ), array( 'status' => 400 ) );
		}

		return $parent->ID;
	}
endif;

// Whether any note, published or not, follows up on this one
if ( ! function_exists( 'notas_follow_ups_any_status' ) ) :
	function notas_follow_ups_any_status( $post_id ) {
		return (bool) get_posts(
			array(
				'post_type'      => 'post',
				'post_status'    => array( 'publish', 'draft', 'pending', 'future', 'private' ),
				'post_parent'    => (int) $post_id,
				'posts_per_page' => 1,
				'fields'         => 'ids',
			)
		);
	}
endif;

// notas_parent in the REST API: read here, saved with the note in notas_rest_set_follow_up_parent().
// notas_has_follow_ups: read only.
if ( ! function_exists( 'notas_register_follow_up_rest_field' ) ) :
	function notas_register_follow_up_rest_field() {
		register_rest_field(
			'post',
			'notas_parent',
			array(
				'get_callback'    => function ( $post ) {
					$post = get_post( $post['id'] );
					return $post ? (int) $post->post_parent : 0;
				},
				'update_callback' => '__return_true',
				'schema'          => array(
					'description' => __( 'The note this note follows up on.', 'notas' ),
					'type'        => 'integer',
					'context'     => array( 'view', 'edit' ),
				),
			)
		);

		// So the editors can explain why a note with follow-ups can't be one
		register_rest_field(
			'post',
			'notas_has_follow_ups',
			array(
				'get_callback' => function ( $post ) {
					return notas_follow_ups_any_status( $post['id'] );
				},
				'schema'       => array(
					'description' => __( 'Whether other notes follow up on this one.', 'notas' ),
					'type'        => 'boolean',
					'context'     => array( 'edit' ),
					'readonly'    => true,
				),
			)
		);
	}
endif;
add_action( 'rest_api_init', 'notas_register_follow_up_rest_field' );

if ( ! function_exists( 'notas_rest_set_follow_up_parent' ) ) :
	function notas_rest_set_follow_up_parent( $prepared_post, $request ) {
		if ( ! isset( $request['notas_parent'] ) || is_wp_error( $prepared_post ) ) {
			return $prepared_post;
		}

		$post_id = isset( $prepared_post->ID ) ? (int) $prepared_post->ID : 0;
		$parent  = notas_follow_up_parent_to_store( $post_id, $request['notas_parent'] );
		if ( is_wp_error( $parent ) ) {
			return $parent;
		}

		$prepared_post->post_parent = $parent;
		return $prepared_post;
	}
endif;
add_filter( 'rest_pre_insert_post', 'notas_rest_set_follow_up_parent', 10, 2 );

/* ---------- The picker in the editors ---------- */

if ( ! function_exists( 'notas_register_follow_up_picker' ) ) :
	function notas_register_follow_up_picker() {
		wp_register_script(
			'notas-follow-up-picker',
			get_template_directory_uri() . '/assets/js/follow-up-picker.js',
			array( 'wp-api-fetch', 'wp-components', 'wp-element', 'wp-html-entities', 'wp-i18n' ),
			(string) filemtime( get_theme_file_path( 'assets/js/follow-up-picker.js' ) ),
			true
		);
		wp_set_script_translations( 'notas-follow-up-picker', 'notas' );

		wp_register_style(
			'notas-follow-up-picker',
			get_template_directory_uri() . '/assets/css/follow-up-picker.css',
			array(),
			(string) filemtime( get_theme_file_path( 'assets/css/follow-up-picker.css' ) )
		);
	}
endif;
add_action( 'init', 'notas_register_follow_up_picker' );

// wp-admin's editor: a "Follow-up to" panel in the post's settings
if ( ! function_exists( 'notas_enqueue_follow_up_panel' ) ) :
	function notas_enqueue_follow_up_panel() {
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( ! $screen || 'post' !== $screen->post_type ) {
			return;
		}

		wp_enqueue_script(
			'notas-follow-up-panel',
			get_template_directory_uri() . '/assets/js/follow-up-panel.js',
			array( 'notas-follow-up-picker', 'wp-data', 'wp-editor', 'wp-element', 'wp-i18n', 'wp-plugins' ),
			(string) filemtime( get_theme_file_path( 'assets/js/follow-up-panel.js' ) ),
			true
		);
		wp_set_script_translations( 'notas-follow-up-panel', 'notas' );
		wp_enqueue_style( 'notas-follow-up-picker' );
	}
endif;
add_action( 'enqueue_block_editor_assets', 'notas_enqueue_follow_up_panel' );

/* ---------- The note list's grouping ---------- */

// Apply the visitor's grouping choice before first paint, so the list doesn't change after it shows
if ( ! function_exists( 'notas_list_grouping_script' ) ) :
	function notas_list_grouping_script() {
		wp_print_inline_script_tag(
			"try{if(localStorage.getItem('notas-list-grouped')==='1'){document.documentElement.classList.add('notas-list-grouped')}}catch(e){}"
		);
	}
endif;
add_action( 'wp_head', 'notas_list_grouping_script', 1 );

/* ---------- Moving over links made with the old Parent Post panel ---------- */

// Notas used to keep the link in a _notas_parent_post field. Runs once.
if ( ! function_exists( 'notas_migrate_parent_post_meta' ) ) :
	function notas_migrate_parent_post_meta() {
		global $wpdb;

		if ( get_option( 'notas_follow_ups_version' ) ) {
			return;
		}
		update_option( 'notas_follow_ups_version', 1 );

		$rows = $wpdb->get_results( "SELECT post_id, meta_value FROM {$wpdb->postmeta} WHERE meta_key = '_notas_parent_post'" );
		foreach ( $rows as $row ) {
			$post = get_post( (int) $row->post_id );
			if ( $post && 'post' === $post->post_type && ! $post->post_parent ) {
				$parent = notas_follow_up_parent_to_store( $post->ID, (int) $row->meta_value );
				if ( ! is_wp_error( $parent ) && $parent ) {
					// Straight to the table: this isn't an edit, so the note keeps its place in the list
					$wpdb->update( $wpdb->posts, array( 'post_parent' => $parent ), array( 'ID' => $post->ID ) );
					clean_post_cache( $post->ID );
				}
			}
			delete_post_meta( (int) $row->post_id, '_notas_parent_post' );
		}
	}
endif;
add_action( 'init', 'notas_migrate_parent_post_meta', 20 );
