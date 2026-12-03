<?php
/**
 * Checklist blocks: registration, and ticking items from the front end.
 *
 * A tick changes one item's "checked" attribute in the saved post content.
 * The server reads the latest content, changes just that item and saves, so
 * two quick ticks can't overwrite each other.
 *
 * @package Notas
 */

// Register the checklist and checklist item blocks
if ( ! function_exists( 'notas_register_checklist_blocks' ) ) :
	function notas_register_checklist_blocks() {
		register_block_type( get_theme_file_path( 'blocks/checklist' ) );
		register_block_type( get_theme_file_path( 'blocks/checklist-item' ) );
	}
endif;
add_action( 'init', 'notas_register_checklist_blocks' );

// Let checklist items count towards excerpts, so a checklist-only note
// still gets a preview in the note list.
add_filter(
	'excerpt_allowed_wrapper_blocks',
	function ( $blocks ) {
		$blocks[] = 'notas/checklist';
		return $blocks;
	}
);
add_filter(
	'excerpt_allowed_blocks',
	function ( $blocks ) {
		$blocks[] = 'notas/checklist-item';
		return $blocks;
	}
);

// Front-end ticking, for logged-in users only. Loaded on every page so
// checklists that arrive by AJAX navigation work too.
if ( ! function_exists( 'notas_enqueue_checklist_script' ) ) :
	function notas_enqueue_checklist_script() {
		if ( ! is_user_logged_in() ) {
			return;
		}

		wp_enqueue_script(
			'notas-checklist',
			get_template_directory_uri() . '/assets/js/checklist.js',
			array( 'wp-api-fetch', 'wp-i18n' ),
			wp_get_theme()->get( 'Version' ),
			true
		);
	}
endif;
add_action( 'wp_enqueue_scripts', 'notas_enqueue_checklist_script' );

// REST route: POST /notas/v1/checklist/{post_id}/{uid} with { checked: bool }
if ( ! function_exists( 'notas_register_checklist_route' ) ) :
	function notas_register_checklist_route() {
		register_rest_route(
			'notas/v1',
			'/checklist/(?P<post_id>\d+)/(?P<uid>[A-Za-z0-9_-]+)',
			array(
				'methods'             => WP_REST_Server::CREATABLE,
				'callback'            => 'notas_rest_toggle_checklist_item',
				'permission_callback' => function ( WP_REST_Request $request ) {
					return current_user_can( 'edit_post', (int) $request['post_id'] );
				},
				'args'                => array(
					'checked' => array(
						'type'     => 'boolean',
						'required' => true,
					),
				),
			)
		);
	}
endif;
add_action( 'rest_api_init', 'notas_register_checklist_route' );

// Set the checked state of every checklist item with this uid; returns how many matched
if ( ! function_exists( 'notas_set_checklist_item' ) ) :
	function notas_set_checklist_item( array &$blocks, $uid, $checked ) {
		$matches = 0;

		foreach ( $blocks as &$block ) {
			if ( 'notas/checklist-item' === $block['blockName'] && ( $block['attrs']['uid'] ?? '' ) === $uid ) {
				++$matches;

				// Leave the default (false) out of the comment, as the editor does.
				if ( $checked ) {
					$block['attrs']['checked'] = true;
				} else {
					unset( $block['attrs']['checked'] );
				}

				// Keep the saved markup's class in step, so the block stays valid in the editor.
				$processor = new WP_HTML_Tag_Processor( $block['innerHTML'] );
				if ( $processor->next_tag( 'li' ) ) {
					if ( $checked ) {
						$processor->add_class( 'is-checked' );
					} else {
						$processor->remove_class( 'is-checked' );
					}
					$block['innerHTML'] = $processor->get_updated_html();
				}
				$block['innerContent'] = array( $block['innerHTML'] );
			}

			if ( ! empty( $block['innerBlocks'] ) ) {
				$matches += notas_set_checklist_item( $block['innerBlocks'], $uid, $checked );
			}
		}
		unset( $block );

		return $matches;
	}
endif;

if ( ! function_exists( 'notas_rest_toggle_checklist_item' ) ) :
	function notas_rest_toggle_checklist_item( WP_REST_Request $request ) {
		$post = get_post( (int) $request['post_id'] );

		if ( ! $post ) {
			return new WP_Error( 'notas_checklist_no_post', __( 'That note no longer exists.', 'notas' ), array( 'status' => 404 ) );
		}

		$blocks  = parse_blocks( $post->post_content );
		$checked = (bool) $request['checked'];
		$matches = notas_set_checklist_item( $blocks, (string) $request['uid'], $checked );

		if ( 0 === $matches ) {
			return new WP_Error( 'notas_checklist_no_item', __( 'That item was removed or changed. Reload the note and try again.', 'notas' ), array( 'status' => 404 ) );
		}

		if ( $matches > 1 ) {
			return new WP_Error( 'notas_checklist_ambiguous', __( 'This note has two copies of that item. Open it in the editor and save it once to fix this.', 'notas' ), array( 'status' => 409 ) );
		}

		// A tick isn't worth a revision of its own.
		$had_revisions = remove_action( 'post_updated', 'wp_save_post_revision', 10 );

		$result = wp_update_post(
			array(
				'ID'           => $post->ID,
				'post_content' => wp_slash( serialize_blocks( $blocks ) ),
			),
			true
		);

		if ( $had_revisions ) {
			add_action( 'post_updated', 'wp_save_post_revision', 10, 1 );
		}

		if ( is_wp_error( $result ) ) {
			return $result;
		}

		return rest_ensure_response(
			array(
				'checked'  => $checked,
				'modified' => get_post_modified_time( 'c', true, $post->ID ),
			)
		);
	}
endif;
