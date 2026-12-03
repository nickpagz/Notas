<?php
/**
 * Move to Trash from the note list, with Undo.
 *
 * Rows in the note list get a trash button for notes the user may delete
 * (see notas_get_note_list()); assets/js/note-trash.js moves the note to
 * the Trash through the REST API and offers Undo, which restores it here.
 *
 * Trashing and restoring both update a post, which would also change its
 * last-edited date and so its place in the list. The date is kept when a
 * note is trashed and put back when it's restored, from here or wp-admin.
 *
 * @package Notas
 */

if ( ! function_exists( 'notas_enqueue_note_trash' ) ) :
	function notas_enqueue_note_trash() {
		if ( is_admin() || ! current_user_can( 'edit_posts' ) ) {
			return;
		}

		wp_enqueue_script(
			'notas-note-trash',
			get_template_directory_uri() . '/assets/js/note-trash.js',
			array( 'wp-api-fetch', 'wp-i18n' ),
			(string) filemtime( get_theme_file_path( 'assets/js/note-trash.js' ) ),
			true
		);
		wp_set_script_translations( 'notas-note-trash', 'notas' );
	}
endif;
add_action( 'wp_enqueue_scripts', 'notas_enqueue_note_trash' );

// Remember the last-edited date before the note goes to the Trash
if ( ! function_exists( 'notas_keep_modified_on_trash' ) ) :
	function notas_keep_modified_on_trash( $post_id ) {
		$post = get_post( $post_id );
		if ( $post ) {
			update_post_meta(
				$post_id,
				'_notas_trashed_modified',
				array(
					'post_modified'     => $post->post_modified,
					'post_modified_gmt' => $post->post_modified_gmt,
				)
			);
		}
	}
endif;
add_action( 'wp_trash_post', 'notas_keep_modified_on_trash' );

// Put it back once the note is out of the Trash
if ( ! function_exists( 'notas_restore_modified_on_untrash' ) ) :
	function notas_restore_modified_on_untrash( $post_id ) {
		global $wpdb;

		$dates = get_post_meta( $post_id, '_notas_trashed_modified', true );
		delete_post_meta( $post_id, '_notas_trashed_modified' );

		if ( is_array( $dates ) && ! empty( $dates['post_modified'] ) && ! empty( $dates['post_modified_gmt'] ) ) {
			$wpdb->update(
				$wpdb->posts,
				array(
					'post_modified'     => $dates['post_modified'],
					'post_modified_gmt' => $dates['post_modified_gmt'],
				),
				array( 'ID' => $post_id )
			);
			clean_post_cache( $post_id );
		}
	}
endif;
add_action( 'untrashed_post', 'notas_restore_modified_on_untrash' );

// REST route for Undo: POST /notas/v1/notes/{id}/restore
if ( ! function_exists( 'notas_register_note_restore_route' ) ) :
	function notas_register_note_restore_route() {
		register_rest_route(
			'notas/v1',
			'/notes/(?P<id>\d+)/restore',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'notas_rest_restore_note',
				'permission_callback' => function ( WP_REST_Request $request ) {
					return current_user_can( 'delete_post', (int) $request['id'] );
				},
			)
		);
	}
endif;
add_action( 'rest_api_init', 'notas_register_note_restore_route' );

if ( ! function_exists( 'notas_rest_restore_note' ) ) :
	function notas_rest_restore_note( WP_REST_Request $request ) {
		$post = get_post( (int) $request['id'] );

		if ( ! $post || 'trash' !== $post->post_status ) {
			return new WP_Error( 'notas_not_in_trash', __( 'That note isn’t in the Trash.', 'notas' ), array( 'status' => 404 ) );
		}

		// Back to how it was (published or draft), not core's default of draft
		add_filter( 'wp_untrash_post_status', 'wp_untrash_post_set_previous_status', 10, 3 );
		$restored = wp_untrash_post( $post->ID );
		remove_filter( 'wp_untrash_post_status', 'wp_untrash_post_set_previous_status', 10 );

		if ( ! $restored ) {
			return new WP_Error( 'notas_restore_failed', __( 'The note couldn’t be restored.', 'notas' ), array( 'status' => 500 ) );
		}

		return rest_ensure_response(
			array(
				'id'     => $post->ID,
				'status' => get_post_status( $post->ID ),
				'link'   => get_permalink( $post->ID ),
			)
		);
	}
endif;
